# Diário de obras

Site de relatório diário de obra (RDO) com servidor, login e perfis: obras, clima, equipe, equipamentos, atividades, ocorrências, materiais, fotos, aprovação com assinatura e PDF.

## Publicar o site no GitHub Pages

1. Envie todos os arquivos desta pasta para a raiz de um repositório.
2. Em **Settings > Pages**, escolha **Deploy from a branch**, `main`, `/ (root)`.
3. Abra o endereço no celular e toque em **Instalar**.

Ao enviar uma versão nova, troque o número em `sw.js` (`diario-2`, `diario-3`...). Não há senha nem chave nos arquivos, então o repositório pode ser público.

## Perfis

| Perfil | Obras que vê | O que faz |
|---|---|---|
| Gestor | todas | obras, equipe, dados da empresa, relatórios e aprovação |
| Engenheiro | as liberadas | edita a obra, preenche, aprova, devolve e reabre |
| Encarregado | as liberadas | preenche, anexa fotos e envia para aprovação |
| Cliente | as liberadas | lê e baixa só os relatórios aprovados |

As regras são conferidas no banco (`servidor/banco.sql`), não na tela. Relatório aprovado fica travado para todos, e cada versão aprovada é guardada em `rdo_versoes`.

## Acesso

- O gestor convida em **Equipe > Convidar pessoa**. O link serve uma vez e vence em 7 dias; a própria pessoa cria a senha.
- Senha esquecida: **Equipe > Editar > Gerar link de nova senha**.
- Desativar uma pessoa encerra a sessão dela em todos os aparelhos.
- Oito senhas erradas seguidas bloqueiam o login por 15 minutos.

## Sem internet

Rascunhos e fotos ficam no aparelho e são enviados quando a conexão volta. Aprovar, cadastrar obra e mexer na equipe exigem internet. Se duas pessoas preencherem o mesmo dia, o site pergunta qual versão fica.

## Servidor (Neon, projeto `diario-de-obras`)

- Função `api` (`servidor/index.mjs`), banco Postgres e armazenamento `fotos`, na região `aws-us-east-1`.
- O endereço da API fica em `config.js`. Com ele vazio, o site volta a guardar tudo só no aparelho.
- Ramo `main`: dados reais. Ramo `teste`: cópia para experimentar mudanças.
- Para atualizar a API: `npx neon functions deploy api --src servidor/index.mjs`.
- Para montar em outro projeto: rode `servidor/banco.sql`, crie o armazenamento `fotos`, publique a função e insira o primeiro gestor com um convite (o banco guarda só o SHA-256 do código).

## Arquivos

| Arquivo | Função |
|---|---|
| `index.html` | estrutura e visual |
| `app.js` | telas e regras do diário |
| `acesso.js` | entrada, convite, equipe e conta |
| `servidor.js` | sincronização e uso sem internet |
| `dados.js` | armazenamento no aparelho e fotos |
| `pdf.js` | relatório em PDF |
| `config.js` | endereço do servidor |
| `sw.js`, `manifest.webmanifest` | instalação e abertura sem internet |
| `jspdf.umd.min.js` | biblioteca jsPDF (licença MIT) |
