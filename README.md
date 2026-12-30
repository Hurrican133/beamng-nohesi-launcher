# BeamNG NoHesi Launcher & Mod

Launcher desktop para Windows + Mod completo estilo **No Hesi** (tráfego denso de autoestrada, pontuação em alta velocidade, *Near Miss*, *Close Call*, multiplicador de combo e leaderboard ao vivo) para **BeamNG.drive** e **BeamMP**.

---

## Como Instalar e Abrir (Sem Terminal · 1 Clique)

Escolhe a forma mais simples para ti:

1. **Instalador Windows (Recomendado)**
   - Abre `release\BeamNG NoHesi Launcher Setup 1.0.0.exe` com duplo clique.
   - Cria automaticamente atalhos no **Ambiente de Trabalho** e no **Menu Iniciar** com ícone próprio.
2. **Versão Portátil (Sem Instalação)**
   - Abre `release\BeamNG-NoHesi-Launcher-1.0.0-Portable.exe` diretamente — não instala nada no sistema.
3. **Duplo Clique nesta Pasta (`Abrir NoHesi Launcher.bat`)**
   - Faz duplo clique em **`Abrir NoHesi Launcher.bat`** na raiz do projeto.
   - Deteta automaticamente a versão Portátil, a versão Instalada ou o Electron local e abre a aplicação sem precisares de usar comandos.

---

## Primeira Execução (3 Passos Simples)

O que precisas no PC: **BeamNG.drive** instalado e **BeamMP Client** ([beammp.com](https://beammp.com)).

1. **Configurar Caminhos & Instalar BeamMP-Server (1 Clique)**
   - No separador **Setup & Mod**, o Launcher deteta automaticamente o **BeamNG.drive** e o **BeamMP-Launcher**.
   - Se quiseres fazer **Host** de um servidor para amigos e ainda não tiveres o `BeamMP-Server.exe`, clica em **Instalar Automaticamente (1 Clique)** no cartão do *BeamMP-Server.exe* — o Launcher transfere a versão oficial do GitHub e configura tudo por ti!
2. **Sincronizar o Mod NoHesi**
   - Clica em **Compilar & Sincronizar Mod** (em **Setup & Mod** ou no guia rápido do ecrã inicial).
   - O Launcher empacota automaticamente o `NoHesi.zip` com o HUD e as tuas regras de tráfego/pontuação.
3. **Jogar!**
   - **Modo Solo (Treino):** Clica em **Sincronizar & Jogar Solo** no ecrã inicial para treinar offline com o HUD e tráfego NoHesi.
   - **Entrar num Amigo:** Cola o `IP:Porta` do teu amigo em **Entrar em Amigo** → **Copiar IP & Abrir BeamMP** → no jogo: `Multiplayer → Direct Connect → Ctrl+V`.
   - **Fazer Host com Amigos:** Cola a tua **AuthKey** gratuita ([keymaster.beammp.com](https://keymaster.beammp.com)) em **Definições NoHesi**, guarda e clica em **Iniciar Servidor & Abrir Consola**.

---

## Dicas Dentro do Jogo (BeamNG.drive)

- **Ativar o HUD NoHesi:** No menu lateral do BeamNG, abre **UI Apps → Add App → NoHesi HUD** para ver velocidade, pontuação, multiplicador, barra de combo e leaderboard em tempo real.
- **Ligar/Reiniciar Tráfego IA:** Usa o botão **Tráfego** diretamente no HUD (ou escreve `/traffic` no chat).
- **Amigos não precisam instalar o mod:** Quando entram no teu servidor BeamMP, o `NoHesi.zip` é transferido automaticamente pelo servidor.
- **Partilhar IP com Amigos:** Podes usar **Radmin VPN**, **Tailscale**, **ZeroTier** ou abrir a porta `30814` (UDP/TCP) no router.

---

## Atualizações Automáticas para Amigos (GitHub Releases)

O Launcher inclui um sistema de **atualizações automáticas** que funciona tanto na versão **Instalador Windows (Setup)** como na versão **Portátil (Portable)** — os teus amigos não precisam voltar a baixar ficheiros manualmente.

### 1. Ligar este Projeto ao GitHub (só na primeira vez)

1. Cria um repositório **público** no GitHub (ex: `beamng-nohesi-launcher`).
2. *(Opcional recomendado)* Antes de gerares os `.exe` para os teus amigos, preenche `"nohesiUpdateRepo": "teu-utilizador/beamng-nohesi-launcher"` em `launcher/package.json` — assim o Launcher deles já vem pré-ligado ao teu repositório (também pode ser configurado dentro da app em **Setup & Mod → Atualizações Automáticas**).
3. Liga esta pasta ao teu repositório GitHub:

```powershell
git init
git branch -M main
git remote add origin https://github.com/TEU-UTILIZADOR/beamng-nohesi-launcher.git
```

### 2. Publicar uma Nova Atualização (1 Duplo Clique)

Sempre que quiseres lançar uma nova versão do Launcher ou do Mod para os teus amigos:

1. Faz duplo clique em **`Publicar Atualizacao.bat`** na raiz do projeto.
2. Escreve o novo número de versão (ex: `1.0.1`) e uma mensagem curta das novidades.
3. O script atualiza automaticamente as versões, faz commit, cria a tag `v1.0.1` e envia para o GitHub.
4. O **GitHub Actions** (`.github/workflows/release.yml`) compila automaticamente na nuvem o **Setup `.exe`**, o **Portable `.exe`** e o **`NoHesi.zip`** e publica a Release.
5. Assim que a Release ficar pronta (2–4 minutos), todos os teus amigos recebem automaticamente uma barra de aviso no topo do Launcher para **Descarregar Atualização** e **Instalar & Reiniciar** com 1 clique!

---

## Estrutura do Projeto

- `Abrir NoHesi Launcher.bat` — Atalho duplo-clique sem terminal para abrir o Launcher.
- `Publicar Atualizacao.bat` — Assistente interativo para publicar novas versões no GitHub Releases.
- `.github/workflows/release.yml` — Pipeline GitHub Actions que compila e publica os `.exe` (Setup + Portable) e `NoHesi.zip`.
- `launcher/` — Aplicação desktop Electron + React + TypeScript + Vite + Tailwind CSS.
- `mod/client/` — Extensão Lua do BeamNG (`nohesi_main`) + UI App `NoHesiHUD` (empacotado automaticamente em `NoHesi.zip`).
- `mod/server/` — Plugin Lua para o `BeamMP-Server` (sincronização de definições, leaderboard multiplayer e eventos `[NOHESI_EVENT]`).
- `dist-mod/NoHesi.zip` — Cópia pronta a usar do mod gerada sempre que sincronizas no Launcher.
- `release/` — Instalador NSIS e executável Portátil Windows (`.exe`) gerados pelo build.

---

## Para Programadores (Desenvolvimento & Build)

Requer **Node.js 20+**:

```powershell
# 1. Instalar dependências do launcher
npm run install:all

# 2. Abrir o Launcher em modo de desenvolvimento
npm run dev

# 3. Compilar produção (Electron + Frontend)
npm run build

# 4. Gerar instalador Windows (.exe NSIS e Portable em release/)
npm run dist
```
