const path = require('path');
require('dotenv').config();
const express = require('express');
const { ApolloServer } = require('apollo-server-express');
const { ApolloServerPluginLandingPageLocalDefault } = require('apollo-server-core');
const http = require('http');
const { execute, subscribe } = require('graphql');
const { makeExecutableSchema } = require('@graphql-tools/schema');
const { WebSocketServer } = require('ws');
const { useServer } = require('graphql-ws/lib/use/ws');
const cors = require('cors');

const { connectMongo } = require('./db/mongo');
const typeDefs = require('./graphql/schema');
const resolvers = require('./graphql/resolvers');
const authMiddleware = require('./middleware/auth');

const app = express();

app.use(cors({ origin: '*', credentials: false }));
app.use(express.json());

// Request logger
app.use((req, res, next) => {
  const clientIp = req.headers['x-forwarded-for'] || req.socket.remoteAddress || 'unknown';
  const userAgent = req.headers['user-agent'] || 'unknown';
  console.log(`[HTTP ${req.method}] ${req.originalUrl} | ip=${clientIp} | ua=${userAgent}`);
  next();
});

// Health check
app.get('/', (req, res) =>
  res.json({ status: 'ok', service: 'Streaming Backend', version: '1.0.0' })
);

// Serve static files (optional admin panel)
app.use(express.static(path.join(__dirname, '../public')));

const httpServer = http.createServer(app);

async function startServer() {
  await connectMongo();

  const schema = makeExecutableSchema({ typeDefs, resolvers });

  // WebSocket server for GraphQL subscriptions
  const wsServer = new WebSocketServer({ server: httpServer, path: '/graphql' });
  const serverCleanup = useServer(
    {
      schema,
      execute,
      subscribe,
      onConnect: (ctx) => {
        console.log('[WS] Client connected');
      },
      onDisconnect: () => {
        console.log('[WS] Client disconnected');
      },
    },
    wsServer
  );

  const apolloServer = new ApolloServer({
    schema,
    introspection: true,
    plugins: [
      ApolloServerPluginLandingPageLocalDefault({ embed: true }),
      {
        async serverWillStart() {
          return {
            async drainServer() {
              await serverCleanup.dispose();
            },
          };
        },
      },
    ],
    context: authMiddleware,
    formatError: (error) => {
      console.error('[GraphQL Error]', error.message);
      return {
        message: error.message,
        locations: error.locations,
        path: error.path,
      };
    },
  });

  await apolloServer.start();
  apolloServer.applyMiddleware({ app, cors: false });

  const PORT = process.env.PORT || 4000;
  httpServer.listen(PORT, () => {
    console.log('');
    console.log(`🚀 Server ready at     http://localhost:${PORT}${apolloServer.graphqlPath}`);
    console.log(`🔌 Subscriptions at    ws://localhost:${PORT}/graphql`);
    console.log(`❤️  Health check at     http://localhost:${PORT}/`);
    console.log('');
  });
}

startServer().catch((err) => {
  console.error('❌ Failed to start server:', err);
  process.exit(1);
});
