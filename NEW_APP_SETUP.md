# 🚀 Building a New Backend App — Based on `was-backend` Architecture

This guide documents the exact patterns and structure used in `was-backend` so you can replicate them in any new Node.js GraphQL backend project.

---

## 📁 Project Directory Structure

```
my-new-backend/
├── src/
│   ├── server.js              # Entry point: Express + Apollo + WebSocket
│   ├── db/
│   │   └── mongo.js           # MongoDB connection via Mongoose
│   ├── graphql/
│   │   ├── schema/
│   │   │   ├── index.js       # Loads & merges all .graphql files
│   │   │   ├── index.graphql  # Root Query / Mutation / Subscription types
│   │   │   ├── auth.graphql   # Auth-related types & mutations
│   │   │   └── user.graphql   # User-related types & queries
│   │   └── resolvers/
│   │       ├── index.js       # Merges all resolvers
│   │       ├── auth.js        # OTP, JWT login logic
│   │       └── user.js        # User CRUD resolvers
│   ├── middleware/
│   │   └── auth.js            # JWT Bearer token extractor
│   ├── models/
│   │   └── mongodb/
│   │       └── User.js        # Mongoose model
│   ├── services/
│   │   ├── smsService.js      # MSG91 SMS integration
│   │   └── fileUploadService.js # AWS S3 file upload
│   └── utils/
│       ├── firebase.js        # Firebase Admin SDK init
│       └── pubsub.js          # GraphQL PubSub for subscriptions
├── scripts/
│   └── seed.js                # Database seeding script
├── public/
│   └── admin.html             # Static admin panel
├── .env                       # Environment variables
├── .gitignore
├── Dockerfile
├── package.json
└── render.yaml                # Render.com deployment config
```

---

## 1️⃣ Initialize the Project

```bash
mkdir my-new-backend && cd my-new-backend
npm init -y
npm install express apollo-server-express graphql graphql-ws ws \
  @graphql-tools/load-files @graphql-tools/merge @graphql-tools/schema \
  mongoose dotenv jsonwebtoken bcryptjs cors helmet axios
npm install --save-dev nodemon
```

Set up scripts in `package.json`:

```json
{
  "scripts": {
    "start": "node src/server.js",
    "dev": "nodemon src/server.js",
    "seed": "node scripts/seed.js"
  }
}
```

---

## 2️⃣ Environment Variables (`.env`)

```env
# Server
PORT=4000
NODE_ENV=development

# MongoDB
MONGODB_URI=mongodb+srv://<user>:<password>@cluster.mongodb.net/mydb?retryWrites=true&w=majority

# JWT
JWT_SECRET=your_super_secret_key
JWT_EXPIRES_IN=7d

# AWS S3 (optional)
AWS_ACCESS_KEY_ID=your_access_key
AWS_SECRET_ACCESS_KEY=your_secret_key
AWS_REGION=ap-south-1
AWS_S3_BUCKET_NAME=your-bucket-name

# MSG91 SMS (optional)
MSG91_AUTH_KEY=your_msg91_auth_key
MSG91_SENDER_ID=MYAPP
MSG91_TEMPLATE_ID=your_template_id
MSG91_ENABLED=true

# Firebase (optional - for push notifications)
# Place service-account.json in project root
```

---

## 3️⃣ MongoDB Connection (`src/db/mongo.js`)

```js
const mongoose = require('mongoose');
require('dotenv').config();

async function connectMongo() {
  try {
    await mongoose.connect(process.env.MONGODB_URI, {
      useNewUrlParser: true,
      useUnifiedTopology: true,
    });
    console.log('MongoDB connected successfully');
  } catch (error) {
    console.error('MongoDB connection error:', error);
    process.exit(1);
  }
}

module.exports = { connectMongo };
```

---

## 4️⃣ Mongoose Model (`src/models/mongodb/User.js`)

Pattern from `was-backend` — OTP-based auth, roles, profile, indexed fields:

```js
const mongoose = require('mongoose');
const { Schema } = mongoose;

const UserSchema = new Schema({
  auth: {
    phone: { type: String, required: true, unique: true },
    email: { type: String, unique: true, sparse: true },
    isVerified: {
      phone: { type: Boolean, default: false },
    },
    otp: {
      code: { type: String },
      expiresAt: { type: Date },
      attempts: { type: Number, default: 0 },
    },
  },
  role: {
    type: String,
    enum: ['user', 'admin'],
    default: 'user',
  },
  profile: {
    name: { type: String, required: true },
    avatar: { type: String },
  },
  fcmTokens: [{ type: String, trim: true }], // For push notifications
  createdAt: { type: Date, default: Date.now },
  updatedAt: { type: Date, default: Date.now },
});

// Indexes
UserSchema.index({ 'auth.phone': 1 });
UserSchema.index({ 'auth.otp.expiresAt': 1 }, { expireAfterSeconds: 0 }); // Auto-expire OTPs

UserSchema.set('toJSON', { virtuals: true });
UserSchema.set('toObject', { virtuals: true });

module.exports = mongoose.model('User', UserSchema);
```

---

## 5️⃣ GraphQL Schema

### `src/graphql/schema/index.js` — Merges all `.graphql` files automatically

```js
const path = require('path');
const { loadFilesSync } = require('@graphql-tools/load-files');
const { mergeTypeDefs } = require('@graphql-tools/merge');

const typesArray = loadFilesSync(path.join(__dirname, './**/*.graphql'));
const typeDefs = mergeTypeDefs(typesArray);

module.exports = typeDefs;
```

### `src/graphql/schema/index.graphql` — Root schema

```graphql
schema {
  query: Query
  mutation: Mutation
  subscription: Subscription
}

type Query {
  _empty: String
}

type Mutation {
  _empty: String
}

type Subscription {
  _empty: String
}
```

### `src/graphql/schema/auth.graphql` — Feature-specific types

```graphql
type AuthPayload {
  token: String!
  userId: ID!
}

extend type Mutation {
  requestOtp(phone: String!): Boolean!
  verifyOtp(phone: String!, otp: String!): AuthPayload!
}
```

> **Pattern**: Each feature gets its own `.graphql` file using `extend type Mutation/Query`. They are all auto-merged by `index.js`.

---

## 6️⃣ Auth Middleware (`src/middleware/auth.js`)

JWT Bearer token extractor used as Apollo context:

```js
const jwt = require('jsonwebtoken');

module.exports = ({ req }) => {
  const authHeader = req.headers.authorization;
  if (!authHeader) throw new Error('Authorization header must be provided');

  const token = authHeader.split('Bearer ')[1];
  if (!token) throw new Error('Authentication token must be "Bearer [token]"');

  try {
    return jwt.verify(token, process.env.JWT_SECRET); // Returns decoded user payload
  } catch (err) {
    throw new Error('Invalid/Expired token');
  }
};
```

---

## 7️⃣ Resolvers

### `src/graphql/resolvers/auth.js` — OTP + JWT pattern

```js
const User = require('../../models/mongodb/User');
const jwt = require('jsonwebtoken');

module.exports = {
  Mutation: {
    async requestOtp(_, { phone }) {
      const otpCode = Math.floor(100000 + Math.random() * 900000).toString();
      const expiresAt = new Date(Date.now() + 5 * 60 * 1000); // 5 minutes

      let user = await User.findOne({ 'auth.phone': phone });
      if (!user) {
        user = await User.create({
          auth: { phone, otp: { code: otpCode, expiresAt }, isVerified: { phone: false } },
          role: 'user',
          profile: { name: `User-${phone.slice(-4)}` },
        });
      } else {
        user.auth.otp = { code: otpCode, expiresAt, attempts: 0 };
        await user.save();
      }

      // TODO: Send OTP via SMS service
      console.log(`[DEV] OTP for ${phone}: ${otpCode}`);
      return true;
    },

    async verifyOtp(_, { phone, otp }) {
      const user = await User.findOne({ 'auth.phone': phone });
      if (!user || user.auth.otp?.code !== otp) throw new Error('Invalid OTP');
      if (user.auth.otp.expiresAt < new Date()) throw new Error('OTP expired');

      user.auth.isVerified.phone = true;
      user.auth.otp = {};
      await user.save();

      const token = jwt.sign(
        { userId: user._id, phone: user.auth.phone, role: user.role },
        process.env.JWT_SECRET,
        { expiresIn: process.env.JWT_EXPIRES_IN || '7d' }
      );

      return { token, userId: user._id };
    },
  },
  Query: {},
};
```

### `src/graphql/resolvers/index.js` — Merging all resolvers

```js
const authResolvers = require('./auth');
const userResolvers = require('./user');
// import more resolvers here...

const resolvers = {
  Query: {
    _empty: () => '',
    ...authResolvers.Query,
    ...userResolvers.Query,
  },
  Mutation: {
    ...authResolvers.Mutation,
    ...userResolvers.Mutation,
  },
  Subscription: {
    // ...subscriptionResolvers.Subscription,
  },
};

module.exports = resolvers;
```

> **Pattern**: Each feature resolver exports `{ Query, Mutation, Subscription }`. The `index.js` spreads them all together.

---

## 8️⃣ Main Server (`src/server.js`)

Full setup of Express + Apollo Server + WebSocket subscriptions:

```js
const path = require('path');
require('dotenv').config();
const express = require('express');
const { ApolloServer } = require('apollo-server-express');
const http = require('http');
const { execute, subscribe } = require('graphql');
const { makeExecutableSchema } = require('@graphql-tools/schema');
const { WebSocketServer } = require('ws');
const { useServer } = require('graphql-ws/lib/use/ws');
const { ApolloServerPluginLandingPageLocalDefault } = require('apollo-server-core');
const { connectMongo } = require('./db/mongo');
const typeDefs = require('./graphql/schema');
const resolvers = require('./graphql/resolvers');
const authMiddleware = require('./middleware/auth');
const { parse } = require('graphql');
const cors = require('cors');

const app = express();
app.use(cors({ origin: '*', credentials: false }));
app.use(express.json());

const httpServer = http.createServer(app);

// Request logger
app.use((req, res, next) => {
  console.log(`[HTTP ${req.method}] ${req.originalUrl}`);
  next();
});

// Health check
app.get('/', (req, res) => res.send('Server is running.'));

// Serve static admin panel (optional)
app.use(express.static(path.join(__dirname, '../public')));

async function startServer() {
  await connectMongo();

  const schema = makeExecutableSchema({ typeDefs, resolvers });

  // WebSocket server for subscriptions
  const wsServer = new WebSocketServer({ server: httpServer, path: '/graphql' });
  const serverCleanup = useServer({ schema, execute, subscribe }, wsServer);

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
    context: ({ req }) => {
      try {
        const user = authMiddleware({ req });
        return { user };
      } catch (err) {
        return {}; // Unauthenticated requests get empty context
      }
    },
  });

  await apolloServer.start();
  apolloServer.applyMiddleware({ app, cors: false });

  const PORT = process.env.PORT || 4000;
  httpServer.listen(PORT, () => {
    console.log(`🚀 Server ready at http://localhost:${PORT}${apolloServer.graphqlPath}`);
    console.log(`🔌 Subscriptions ready at ws://localhost:${PORT}/graphql`);
  });
}

startServer().catch((err) => {
  console.error('Failed to start server:', err);
  process.exit(1);
});
```

---

## 9️⃣ Adding a New Feature (Checklist)

When adding a new resource (e.g., `Product`), follow this pattern:

- [ ] Create `src/models/mongodb/Product.js` — Mongoose schema & model
- [ ] Create `src/graphql/schema/product.graphql` — GraphQL types using `extend type Query/Mutation`
- [ ] Create `src/graphql/resolvers/product.js` — Export `{ Query, Mutation }`
- [ ] Register in `src/graphql/resolvers/index.js` — Spread into the master resolvers object

---

## 🔧 Optional Services

### LiveKit (Real-Time Streaming) — `src/services/streamService.js`

Use LiveKit server SDK to issue host/viewer tokens and manage room lifecycle.

Install:

```bash
npm install livekit-server-sdk
```

Add env vars:

```env
# LiveKit (self-hosted or LiveKit Cloud)
# Self-hosted:  wss://your-vps-ip:7880
# Cloud:        wss://<project>.livekit.cloud
LIVEKIT_URL=wss://your-livekit-server.com
LIVEKIT_API_KEY=your_livekit_api_key
LIVEKIT_API_SECRET=your_livekit_api_secret
```

GraphQL stream payload should include connection info:

```graphql
type Stream {
  # ...existing fields
  liveKitUrl: String
  liveKitToken: String
}
```

Resolver behavior pattern:

- `startStream`: generate **host/publisher** token and return it in `liveKitToken`.
- `joinStream`: generate **viewer/subscriber** token and return it in `liveKitToken`.
- `endStream`: call room deletion (`deleteRoom(stream.streamKey)`) to disconnect participants.

Implementation notes:

- In current SDK versions, `AccessToken.toJwt()` is async; token helpers should be `async` + `await`.
- `RoomServiceClient` should use HTTP(S) endpoint. If `LIVEKIT_URL` is `wss://`/`ws://`, convert to `https://`/`http://` for room management calls.
- Keep fallback dev tokens when env vars are missing to avoid blocking local development.

### SMS (MSG91) — `src/services/smsService.js`

```js
const axios = require('axios');

async function sendOTP(phone, otp) {
  if (process.env.MSG91_ENABLED !== 'true') {
    console.log(`[SMS DEV] OTP for ${phone}: ${otp}`);
    return;
  }
  await axios.post('https://api.msg91.com/api/v5/otp', {
    template_id: process.env.MSG91_TEMPLATE_ID,
    mobile: phone,
    authkey: process.env.MSG91_AUTH_KEY,
    otp,
  });
}

module.exports = { sendOTP };
```

### File Upload (AWS S3) — `src/services/fileUploadService.js`

Use pre-signed URLs for upload — the client uploads directly to S3.

```js
const AWS = require('aws-sdk');

function getPresignedUploadUrl(fileName, fileType) {
  const s3 = new AWS.S3({
    region: process.env.AWS_REGION,
    accessKeyId: process.env.AWS_ACCESS_KEY_ID,
    secretAccessKey: process.env.AWS_SECRET_ACCESS_KEY,
    signatureVersion: 'v4',
  });

  return s3.getSignedUrl('putObject', {
    Bucket: process.env.AWS_S3_BUCKET_NAME,
    Key: fileName,
    ContentType: fileType,
    Expires: 300, // 5 minutes
  });
}

module.exports = { getPresignedUploadUrl };
```

### Firebase Admin (Push Notifications) — `src/utils/firebase.js`

```js
const admin = require('firebase-admin');
const serviceAccount = require('../../service-account.json');

admin.initializeApp({
  credential: admin.credential.cert(serviceAccount),
});

module.exports = admin;
```

---

## 🐳 Docker Support

### `Dockerfile`

```dockerfile
FROM node:18-alpine
WORKDIR /app
COPY package*.json ./
RUN npm install --production
COPY . .
EXPOSE 4000
CMD ["node", "src/server.js"]
```

### `.dockerignore`

```
node_modules
.env
.git
```

---

## ☁️ Deployment (Render.com)

### `render.yaml`

```yaml
services:
  - type: web
    name: my-new-backend
    env: node
    buildCommand: npm install
    startCommand: node src/server.js
    envVars:
      - key: NODE_ENV
        value: production
      - key: PORT
        value: 4000
      - key: MONGODB_URI
        sync: false
      - key: JWT_SECRET
        sync: false
```

---

## ✅ Run Locally

```bash
# Development (with auto-reload)
npm run dev

# Production
npm start

# Seed database
npm run seed
```

GraphQL Playground will be available at: **http://localhost:4000/graphql**

---

## 🗂️ Key Architecture Decisions

| Decision | Pattern Used |
|---|---|
| API Layer | GraphQL via Apollo Server (not REST) |
| Schema | Multiple `.graphql` files, auto-merged |
| Resolvers | Feature-based files, spread into one object |
| Auth | JWT Bearer tokens via Apollo `context` |
| Database | MongoDB + Mongoose (primary) |
| Real-time | WebSocket subscriptions via `graphql-ws` |
| File Storage | AWS S3 with pre-signed URLs |
| SMS | MSG91 with fallback to console logging |
| Push Notifications | Firebase Admin SDK |
| Dev Server | nodemon |
| Deployment | Docker + Render.com |
