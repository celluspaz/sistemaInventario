# 📦 Sistema de Inventário (Prefeitura)

Um sistema web completo, interativo e visual para gerenciamento e mapeamento de ativos de TI (computadores, monitores, impressoras) com base em plantas-baixas (grids) dos setores. 

Desenvolvido com foco em velocidade, leveza e auditoria.

## 🚀 Funcionalidades

- **Dashboard Geral:** Visão rápida da quantidade de equipamentos cadastrados em todo o prédio.
- **Mapeamento em Planta Baixa:** Interface em formato de grid (grade) onde é possível posicionar visualmente Mesas, Impressoras, Portas e Estabilizadores.
- **Gerenciamento de Equipamentos:** Cadastro detalhado de qual equipamento está em qual mesa, contendo tipo, marca/descrição e o nome do usuário responsável.
- **Alerta de Múltiplos Usuários:** Um "indicador visual de risco" que pinta a máquina de vermelho no mapa caso ela seja utilizada por várias pessoas.
- **Logs de Auditoria:** Um histórico completo (por setor) detalhando cada ação realizada, quem e quando (ideal para rastreabilidade).
- **Exportação e Backup:**
  - `Exportar CSV:` Gera uma planilha completa para Excel detalhando o setor, máquina, usuário e os totais da infraestrutura.
  - `Backup JSON:` Gera o dump completo do banco de dados para restauração rápida.

## 🛠️ Tecnologias Utilizadas

- **Frontend:** HTML5, CSS3, JavaScript Vanilla. Interface "Glassmorphism" construída do zero, leve, sem bibliotecas pesadas. Ícones fornecidos por *FontAwesome*.
- **Backend:** Node.js com Express (API REST).
- **Banco de Dados:** PostgreSQL (Persistência segura e robusta).
- **Infraestrutura:** Docker e Docker Compose (Containerização).

## ⚙️ Como rodar o projeto localmente

Para rodar este projeto na sua máquina, a única exigência é ter o **Docker** instalado. Não é preciso instalar o Node.js ou o PostgreSQL manualmente.

1. Clone ou baixe este repositório.
2. Abra o terminal na pasta do projeto e execute:
   ```bash
   docker compose up --build -d
   ```
3. Acesse o sistema pelo navegador na porta 3000:
   ```
   http://localhost:3000
   ```
O banco de dados é automaticamente inicializado e os setores padrão da prefeitura já virão pré-cadastrados (seeder nativo). Todo o armazenamento é guardado em um **Volume do Docker** (`pgdata`), ou seja, se você desligar o computador ou reiniciar o contêiner, seus dados estarão à salvo!

## 📄 Estrutura de Arquivos

- `app.js` e `index.html`: Toda a lógica visual do frontend, chamadas de API e montagem do mapa (Grid).
- `server.js`: O coração do backend, responsável por conversar com o banco de dados e fornecer as rotas REST (`/api/*`).
- `docker-compose.yml`: As regras de criação e orquestração dos contêineres (Node App + PostgreSQL).
