# Downbot

An AI chat assistant built with React and Node.js. Downbot runs a LangChain agent
that can search the web through MCP, remembers facts about each user across
conversations, and streams its replies token by token.

## Features

- **AI agent with tool calling.** Each reply is produced by a LangChain agent
  (`createAgent`) that decides when to call its tools.
- **Web search through MCP.** The agent connects to Tavily's remote MCP server
  with `@langchain/mcp-adapters`. Web search is optional: without `TAVILY_URL`,
  or if the server is down, the agent still answers using its other tools.
- **Long-term memory.** `getUserContext` and `setUserContext` tools let the agent
  save and recall lasting facts about the signed-in user (stored in MongoDB).
- **Switchable chat provider.** Replies come from Groq (`openai/gpt-oss-120b`)
  or Cohere Command A, chosen with `CHAT_PROVIDER`. Groq also generates each
  conversation title with structured output validated by Zod; if that fails,
  a title is built from the first message instead.
- **Streaming over Server-Sent Events.** Tokens appear as they are generated.
  If the model fails mid-reply, the server sends an error event the UI shows to
  the user, and keeps the partial reply. Closing the tab stops generation.
- **Conversation history.** Conversations and messages are stored per user;
  every read checks that the conversation belongs to the requester.
- **Secure authentication.** 15-minute JWT access tokens held in memory, rotating
  7-day refresh tokens in HTTP-only cookies, bcrypt, rate-limited login.
- **Tested.** Node test runner + Supertest + in-memory MongoDB on the backend;
  Vitest + Testing Library on the frontend.

## Tech stack

| Area | Tools |
| --- | --- |
| AI | LangChain, MCP (`@langchain/mcp-adapters`), Groq, Cohere Command A, Zod |
| Backend | Node.js, Express 5, MongoDB, Mongoose, JWT, express-validator |
| Frontend | React 19, Redux Toolkit, React Router, Tailwind CSS 4, Vite, react-markdown |
| Testing | Node test runner, Supertest, mongodb-memory-server, Vitest, Testing Library |

## How a message flows

```text
React composer
  -> POST /api/v1/conversation   (Bearer access token)
  -> requireAuth -> validator -> conversation.controller
       1. new conversation? Groq generates a title (structured output)
       2. load history from MongoDB, save the user message
       3. LangChain agent (Groq or Cohere) + tools: memory, Tavily MCP web search
       4. stream text chunks back as SSE `data:` events
       5. save the assistant reply
  -> frontend SSE parser -> Redux -> live Markdown rendering
```

## Run locally

Requirements: Node.js **22.22+** and MongoDB (local, Docker, or Atlas).

```sh
npm install
cp backend/.env.example backend/.env
node -e "console.log(require('crypto').randomBytes(48).toString('hex'))"
# Run that command twice and put different values in ACCESS_TOKEN_SECRET and
# REFRESH_TOKEN_SECRET. Add GROQ_API_KEY. COHERE_API_KEY and TAVILY_URL are optional.

# No local MongoDB? Start one with Docker:
docker run -d --name downbot-mongo -p 27017:27017 mongo:8

npm run dev
```

Open **http://127.0.0.1:5173**. The API listens on port **5001**. Keep the same
hostname while testing; switching between `localhost` and `127.0.0.1` changes cookies.

| Variable | Required | Purpose |
| --- | --- | --- |
| `MONGODB_URI` | yes | MongoDB connection string |
| `ACCESS_TOKEN_SECRET` / `REFRESH_TOKEN_SECRET` | yes | Two different secrets, 32+ characters |
| `GROQ_API_KEY` | yes | Conversation titles; chat model when Cohere is not used |
| `COHERE_API_KEY` | no | Use Cohere Command A as the chat model |
| `CHAT_PROVIDER` | no | `groq` or `cohere`. Default: `cohere` if its key is set, else `groq` |
| `TAVILY_URL` | no | Tavily MCP URL (`https://mcp.tavily.com/mcp/?tavilyApiKey=...`) for web search |

## Checks

```sh
npm run lint
npm test
npm run build
```

Backend tests start an isolated MongoDB with `mongodb-memory-server` (the first
run downloads a MongoDB binary) and never call an AI provider.

## Architecture

```text
backend/src/
  routes/ -> controller/ -> DAO/ -> models/
  services/ai/  chat model, title generation, agent tools (memory + MCP)
  config/       environment validation and database connection
  middleware/   authentication, validation, centralized errors
  validators/   express-validator rules
  utils/        JWT, response helpers, AppError

frontend/src/
  app/          routing and Redux store
  features/auth/          login, registration, session refresh
  features/conversation/  sidebar, message thread, composer, SSE client
    each feature: API/ -> Hooks/ -> State/ -> UI/
```

UI components never call the network or dispatch Redux actions directly; hooks
connect the API and state layers.

## Sessions and security

- Access JWTs expire after 15 minutes and live only in Redux memory. A page reload
  restores the session through the refresh cookie.
- Refresh JWTs expire after seven days, in an HTTP-only `SameSite=Strict` cookie
  scoped to `/api/v1/auth`, `Secure` in production.
- Refresh tokens rotate with an atomic compare-and-swap, so an old cookie cannot be replayed.
- Every authenticated request loads the account, so deleted users lose access immediately.
- Passwords use bcrypt. Failed login/registration attempts are rate limited per IP.
- Concurrent 401s in one tab share a single refresh request.

## Production

`npm run build` creates `frontend/dist`. Serve it behind an HTTPS reverse proxy that
forwards `/api/*` to the Express API and keeps the frontend and API on the same
origin. Set `NODE_ENV=production`, provide MongoDB, the secrets and API keys, and run
`npm start`. Configure Express `trust proxy` for your proxy so rate limiting sees real IPs.

See the [auth API documentation](./backend/README.md) for request and response examples.

## Credits

The starting codebase was built during a cohort class project with instructor
[Ankur Prajapati](https://github.com/ankurdotio). The commit history shows the
original import and every change I made after it.
