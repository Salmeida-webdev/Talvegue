# Talvegue

Plataforma demonstrativa de gestão financeira multiempresa, com fluxo de caixa, contas a pagar e receber, conciliação, aprovações, documentos, estoque, vendas e relatórios.

## Executar localmente

Requer Node.js 22.13 ou superior.

```bash
npm ci
npm run dev
```

Abra http://127.0.0.1:5173. O ambiente local usa D1 e R2 emulados pelo Miniflare, com persistência em `.local-state`. A primeira entrada prepara os dados fictícios. Selecione um perfil na tela de acesso para preencher e-mail e senha.

## Arquitetura

- Interface React e Vite, com carregamento sob demanda dos módulos de operação e importação.
- Netlify serve a interface e a função de encaminhamento da API.
- Cloudflare Workers executa a API, D1 armazena os dados e R2 guarda os anexos.
- A API valida sessão, vínculo com a empresa e permissões em cada operação. A função Netlify encaminha as solicitações para a API HTTPS. A API exige sessão válida e verifica a origem nas operações de escrita.
- A política CSP é emitida por uma função de borda com nonce por resposta. O HTML recebe nonce apenas no script da aplicação.

## Verificação

```bash
npm test
```

Os testes usam dados sintéticos e verificam autenticação, isolamento, permissões, movimentações, conciliação, aprovações, importações e respostas de segurança.

## Publicação

O arquivo `wrangler.jsonc` descreve os recursos Cloudflare do projeto publicado. O encaminhamento usa as origens públicas declaradas em `netlify/functions/api.mjs` e `wrangler.jsonc`. Atualize ambas ao mudar o domínio. As sessões são protegidas por cookies HttpOnly, Secure e SameSite=Strict.

A migração está em `drizzle/0000_talvegue.sql`. O gerador `scripts/export-seed.mjs` produz lotes SQL parametrizados de dados fictícios em um diretório vazio. A inicialização remota deve ocorrer antes da publicação. O Worker publicado não executa a geração de dados no login.

## Limites

Este ambiente contém dados e credenciais públicas de demonstração. Os perfis compartilham uma base de teste e não devem receber dados reais ou informações confidenciais. Transferências e aprovações representam lançamentos internos, sem conexão bancária real. O copiloto utiliza consultas e classificação locais.

Desenvolvido por LMX Soluções Digitais/Segundo Almeida.
