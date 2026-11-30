// Testa os itens sigilosos.
//
// O QUE ISTO É, e o teste existe em parte para manter essa fronteira honesta:
//   É     esconder da TELA — contra quem olha por cima do ombro e contra quem
//         usa o app sem precisar ver aquilo.
//   NÃO É criptografia. O texto segue legível para quem abrir o arquivo no
//         OneDrive, e os anexos moram em pastas de lá.
//
// O erro fácil aqui não é o mascaramento em si: é a BUSCA. Mascarar a linha e
// deixar o texto procurável permitiria confirmar um segredo digitando-o —
// a linha mascarada apareceria no resultado.
const fs = require("fs");
const src = fs.readFileSync((process.env.ALVO_HTML || require("path").join(__dirname, "..", "index.html")), "utf8");

function ex(n, prefixo) {
  const marca = (prefixo || "function ") + n + "(";
  const i = src.indexOf(marca);
  if (i < 0) throw new Error("nao achei " + n);
  let d = 0, f = -1;
  for (let j = src.indexOf("{", i); j < src.length; j++) {
    if (src[j] === "{") d++; else if (src[j] === "}") { d--; if (!d) { f = j + 1; break; } }
  }
  return src.slice(i, f);
}

globalThis.sigiloLiberadoAte = 0;
eval([ex("sigiloDestrancado"), ex("sigiloOculto"),
      src.match(/^const COLUNAS_SIGILOSAS = .*$/m)[0].replace("const ", "globalThis."),
      src.match(/^const SIGILO_MINUTOS = .*$/m)[0].replace("const ", "globalThis."),
      "globalThis.sigiloOculto = sigiloOculto;",
      "globalThis.sigiloDestrancado = sigiloDestrancado;"].join("\n"));

const casos = [];
const ok = (d, c, extra) => casos.push([d + (c || !extra ? "" : "  <- " + extra), !!c]);

/* ---- 1. quando esconde ---- */
globalThis.sigiloLiberadoAte = 0;
ok("item comum nunca fica oculto", sigiloOculto({ title: "x" }) === false);
ok("item sigiloso fica oculto quando trancado", sigiloOculto({ sigiloso: true }) === true);
ok("nada quebra com tarefa ausente", sigiloOculto(null) === false);

globalThis.sigiloLiberadoAte = Date.now() + 60000;
ok("destrancado, o sigiloso aparece", sigiloOculto({ sigiloso: true }) === false);
ok("e o comum segue aparecendo", sigiloOculto({ title: "x" }) === false);

// O prazo é o que protege quem se levanta da mesa: destrancar não pode valer
// para sempre.
globalThis.sigiloLiberadoAte = Date.now() - 1;
ok("prazo vencido tranca de novo", sigiloOculto({ sigiloso: true }) === true);
ok("o prazo é curto o bastante para servir", SIGILO_MINUTOS > 0 && SIGILO_MINUTOS <= 30,
   SIGILO_MINUTOS + " min");
ok("e há um relógio que tranca sozinho",
   /setTimeout\(\(\) => \{ sigiloLiberadoAte = 0; renderTasks\(\); \}/.test(src));

/* ---- 2. o que some e o que fica ---- */
["note", "links", "attach", "documento", "audio", "resumo"].forEach(c => {
  ok("a coluna " + c + " é mascarada", COLUNAS_SIGILOSAS.indexOf(c) >= 0);
});
// O TITULO NAO: mascarado, ele saia da busca junto, e com qualquer texto
// digitado em Buscar a linha DESAPARECIA da lista — parecendo perda de dados.
// Foi relatado em uso real, com dois certificados marcados.
ok("o título NÃO é mascarado: é a alça da linha",
   COLUNAS_SIGILOSAS.indexOf("title") < 0);
ok("e o código explica por quê", /O TITULO NAO ENTRA/.test(src));
// Mascarar tudo viraria uma parede de pontinhos e a tabela deixaria de servir
// para trabalhar — aí ninguém usa o recurso.
["company", "assignee", "status", "dueDate", "items", "title"].forEach(c => {
  ok("a coluna " + c + " continua visível", COLUNAS_SIGILOSAS.indexOf(c) < 0);
});

/* ---- 3. O VAZAMENTO PELA BUSCA ---- */
const hay = ex("taskSearchHaystack");
ok("o conteúdo sai do texto procurável enquanto trancado",
   /if \(sigiloOculto\(task\)\)\{/.test(hay));
// A posição 0 é o título. Mantê-la é o que impede a linha de sumir da lista.
ok("mas o título continua procurável, senão a linha some da lista",
   /\[4, 7, 8, 13\]\.forEach/.test(hay));
ok("e o código diz por quê", /palavra secreta|confirmar que ela esta la|bastava procurar/.test(hay));
// Sem isto, destrancar não invalidaria o cache e a busca seguiria sem achar o
// que já está à vista.
ok("o estado do cadeado entra na assinatura do cache",
   /partes\.push\(sigiloOculto\(task\) \? "1" : "0"\)/.test(hay));

/* ---- 4. mascarar num lugar só ---- */
// Espalhar a regra pelos construtores faria a próxima coluna nascer
// desprotegida sem ninguém notar.
const linha = ex("renderTaskRow");
ok("o mascaramento acontece ao montar a linha, não dentro de cada célula",
   /if \(sigiloOculto\(task\) && COLUNAS_SIGILOSAS\.indexOf\(key\) >= 0\) mascararCelula\(td\)/.test(linha));
const masc = ex("mascararCelula");
ok("a célula mascarada perde o conteúdo de verdade, não só visualmente",
   /td\.innerHTML = ""/.test(masc));
ok("e a máscara é clicável, para revelar dali mesmo",
   /addEventListener\("click"[\s\S]{0,80}revelarSigilosos\(\)/.test(masc));

/* ---- 5. revelar ---- */
const rev = ex("revelarSigilosos", "async function ");
ok("revelar pede a SENHA DO SIGILO, nao a geral",
   /pedirSenhaDoSigilo\("verSigiloso"/.test(rev));
ok("e libera todos de uma vez", /sigiloLiberadoAte = Date\.now\(\)/.test(rev));
// O comentario fica ACIMA da funcao, entao a busca e no arquivo inteiro.
ok("o código explica por que não é item a item",
   /faria a pessoa desistir/.test(src));
ok("há como trancar na hora, sem esperar o prazo",
   /function trancarSigilosos/.test(src) && /id="sigiloLockBtn"/.test(src));
ok("e a tela avisa enquanto está destrancado, com os minutos restantes",
   /Sigilosos \\u00e0 vista/.test(ex("atualizaBotaoSigilo")) &&
   /faltam/.test(ex("atualizaBotaoSigilo")));

/* ---- 6. marcar, e a honestidade sobre o limite ---- */
const alt = ex("alternarSigilo", "async function ");
ok("marcar pede a SENHA DO SIGILO, nao a geral",
   /pedirSenhaDoSigilo\("marcarSigiloso"/.test(alt));
ok("ao marcar, a tela diz que NÃO protege o anexo",
   /N\\u00c3O protege o arquivo anexado/.test(alt));
ok("e diz que não protege quem abre a pasta do OneDrive",
   /abrir a pasta[\s\S]{0,40}OneDrive/.test(alt));
ok("o aviso aparece só ao MARCAR, não ao desmarcar",
   alt.indexOf("if (!task.sigiloso)") < alt.indexOf("N\\u00c3O protege"));
ok("desmarcar remove o campo em vez de gravar false",
   /delete task\.sigiloso/.test(alt));
ok("quem não pode editar não marca nada", /if \(!canEdit\) return;/.test(alt));

/* ---- 7. as duas ações entram na lista do administrador ---- */
ok("ver sigiloso é configurável",
   /\{ key: "verSigiloso",\s+label: "Ver o conteúdo de itens sigilosos" \}/.test(src));
ok("marcar sigiloso também",
   /\{ key: "marcarSigiloso", label: "Marcar e desmarcar item como sigiloso" \}/.test(src));
ok("a coluna existe na tabela", /\{ key: "sigilo", label: "Sigilo" \}/.test(src));

/* ---- 8. a senha propria do sigilo ----
   A senha geral e pedida o dia inteiro para mover coluna, excluir tarefa,
   gravar audio — quem edita o app a conhece. Proteger certificado com ela nao
   protege de ninguem. */
const confere = ex("senhaSigiloConfere", "async function ");
const pedir = ex("pedirSenhaDoSigilo", "async function ");

ok("ha uma senha de sigilo separada", /function senhaSigiloDefinida/.test(src));
ok("guardada como hash com sal, nunca em texto",
   /hashDaSenha\(tentativa, usersData\.senhaSigilo\.sal\)/.test(confere));
// Sem isto, quem ja marcou itens ficaria trancado para fora ao atualizar o app.
ok("enquanto nao houver uma, vale a senha geral",
   /if \(!senhaSigiloDefinida\(\)\) return await senhaAcoesConfere\(tentativa\)/.test(confere));
ok("mas o painel avisa, em vermelho, que e isso que esta valendo",
   /Ainda sem senha pr/.test(src) && /senhaSigiloEstado\.alerta\{color:var\(--danger\)/.test(src));
ok("sem crypto, recusa em vez de deixar passar",
   /catch\(e\)\{[\s\S]{0,160}return false;/.test(confere));
ok("a acao continua podendo ser desligada pelo administrador",
   /if \(!exigeSenhaPara\(acao\)\) return true;/.test(pedir));
ok("senha errada avisa e nao libera",
   /avisar\("Senha incorreta\."\)/.test(pedir) && /return false;/.test(pedir));

const salvar = ex("salvarSenhaSigilo", "async function ");
ok("a senha nova exige o minimo e a repeticao",
   /length < 4/.test(salvar) && /nova !== repete/.test(salvar));
ok("rele a lista antes de gravar, por causa de outra aba",
   /await loadUsers\(\)/.test(salvar));
// Trocar a senha com os itens a vista deixaria quem estava olhando continuar
// olhando ate o prazo acabar.
ok("ao trocar a senha, os sigilosos voltam a ficar escondidos",
   /trancarSigilosos\(\)/.test(salvar));

let n = 0;
console.log("");
for (const [d, c] of casos) { if (c) n++; console.log((c ? "ok    " : "FALHA ") + d); }
console.log("\n" + n + "/" + casos.length + " ok");
process.exit(n === casos.length ? 0 : 1);
