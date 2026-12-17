# Meu financiamento (CAIXA)

App de celular para acompanhar um financiamento da CAIXA. Cada pessoa entra com a própria conta do Google e os dados ficam numa planilha no Drive dela.

Você faz os passos 1 a 3 uma vez só. Seu amigo só precisa do passo 4.

Nos exemplos, troque `SEU-USUARIO` pelo seu usuário do GitHub.

## 1. Colocar o app no ar (GitHub)

1. No GitHub, crie um repositório **público** chamado `financiamento-caixa`.
2. Nele, vá em **Add file**, depois **Upload files**. Arraste tudo o que está **dentro** desta pasta, com as pastas `fontes` e `icones` junto. Clique em **Commit changes**.
3. Vá em **Settings**, depois **Pages**. Em **Source**, escolha **Deploy from a branch**. Escolha `main` e `/ (root)`. Clique em **Save**.
4. Espere alguns minutos e abra `https://SEU-USUARIO.github.io/financiamento-caixa/`

O app já funciona aqui, mas salva só no celular. O repositório é público, e isso não expõe seus dados: ele só tem o código. Nunca suba nele sua planilha nem a cópia `.json`.

## 2. Criar o código de acesso (Google)

1. Abra https://console.cloud.google.com e crie um projeto. Pode chamar de `Meu financiamento`.
2. Na busca do topo, ache **Google Sheets API** e clique em **Enable** (Ativar). Faça o mesmo com a **Google Drive API**.
3. Abra **Google Auth Platform** (tela de permissão OAuth) e clique em **Get started**. Preencha o nome do app e o seu e-mail. Em **Audience**, escolha **External**.
4. Em **Data Access**, adicione só esta permissão: `https://www.googleapis.com/auth/drive.file`
5. Em **Audience**, clique em **Publish app**. Em modo de teste só entra quem você cadastrar, e a permissão vence em 7 dias.
6. Em **Clients**, clique em **Create client**, tipo **Web application**, e preencha:
   - **Authorized JavaScript origins**: `https://SEU-USUARIO.github.io` (sem barra no fim e sem o nome do app)
   - **Authorized redirect URIs**: `https://SEU-USUARIO.github.io/financiamento-caixa/` (com a barra no fim)
7. Copie o **Client ID**. Ele termina em `.apps.googleusercontent.com`.

O Google também mostra um *client secret*. Não use e não coloque no GitHub.

## 3. Ligar os dois

1. No GitHub, abra o arquivo `config.js` e clique no lápis.
2. Cole o Client ID entre as aspas: `CLIENT_ID: '123-abc.apps.googleusercontent.com'`
3. Clique em **Commit changes** e espere uns minutos.

## 4. Instalar no celular

- **Android**: abra o link no Chrome, toque nos três pontinhos e em **Instalar app** (ou **Adicionar à tela inicial**).
- **iPhone**: abra o link no Safari, toque em **Compartilhar** e em **Adicionar à Tela de Início**.

Depois de instalar, abra pelo ícone. Aí importe sua planilha ou toque em **Do zero**, e toque no aviso embaixo do nome para **Entrar com o Google**.

Se você já marcou coisas na versão do Claude, abra ela, toque em **Baixar uma cópia** e importe esse arquivo `.json` aqui.

## Como funciona no dia a dia

- Tudo é salvo primeiro no celular. Depois vai para a planilha.
- **Tudo na planilha**: está igual nos dois lugares. **2 mudanças esperando**: falta enviar.
- O Google libera o acesso por 1 hora. Depois disso, um toque em **Sincronizar** resolve.
- Celular novo: instale, toque em **Já uso em outro celular** e entre com a mesma conta.
- Dois celulares na mesma conta funcionam. Se os dois mudarem o mesmo boleto, vale o que sincronizar por último.
- Pode renomear ou mover a planilha, e criar abas suas nela. Não mexa na primeira linha nem na coluna **Código**.
- A aba **Resumo** é só para olhar. O app escreve nela e nunca lê.
- Não coloque CPF, número do contrato nem senha.

## Se der erro

| Aparece | O que fazer |
|---|---|
| `origin_mismatch` | Confira o endereço em Authorized JavaScript origins |
| `redirect_uri_mismatch` | Confira a barra no fim em Authorized redirect URIs |
| Falta ligar a API no Google | Ative as duas APIs do passo 2 e espere alguns minutos |
| `access_denied` logo ao entrar | Faltou o Publish app |
| A janela do Google não abre | Toque em Entrar nesta mesma tela |
| Só neste celular, e "ainda não foi ligado" | O Client ID não foi colado, ou o GitHub ainda está publicando |

## Para quem vai mexer no código

Sem framework e sem servidor. Cada arquivo tem um papel:

- `engine.js`: as contas do financiamento, iguais às da planilha original.
- `app.js`, `graficos.js`: telas e gráficos.
- `sistema.css` e `pecas.js`: o sistema visual, igual no app da CAIXA e no da construtora. Medidas, cores e peças (cartão, linha que abre, boleto, filtro, janelas, botão). Mudou um, copie para o outro app.
- `temas.css`: cores e letras dos 4 visuais.
- `importa.js`: lê o `.xlsx` do modelo.
- `abas.js`: transforma os dados em abas e as abas em dados. Também junta mudanças de dois aparelhos.
- `sincronia.js`: login e conversa com o Google.
- `sw.js`: faz o app abrir sem internet. **Se mudar qualquer arquivo (menos `config.js`), mude também a `VERSAO` nele**, senão os celulares continuam com a versão antiga.

Decisões que importam:

- **Junção em três vias.** O app guarda a última versão que estava igual nos dois lados. Comparando com ela, sabe o que mudou aqui e o que mudou na planilha, item por item.
- **Gravação única.** Todas as abas vão num pedido só. Ou entra tudo, ou não entra nada.
- **Permissão mínima.** Com `drive.file`, o app só acessa os arquivos que ele mesmo criou.
- **Acesso de 1 hora.** Sem servidor não dá para renovar sozinho, porque a renovação exige um segredo que ficaria exposto no código.

As fontes são livres (SIL OFL, textos em `fontes/licencas`). A leitura de `.xlsx` usa SheetJS 0.18.5 (Apache 2.0).
