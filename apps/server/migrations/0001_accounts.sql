-- Logins, businesses and their products. Moved here from Supabase; see docs/accounts.md.
-- The first five tables belong to Better Auth, so their names and columns are its own. Times are ISO text in UTC.

CREATE TABLE "user" (
  "id" TEXT PRIMARY KEY NOT NULL,
  "name" TEXT NOT NULL,
  "email" TEXT NOT NULL UNIQUE,
  "emailVerified" INTEGER NOT NULL,
  "image" TEXT,
  "createdAt" DATE NOT NULL,
  "updatedAt" DATE NOT NULL,
  -- The guest wallet the ID was made with, which it takes over
  "claim" TEXT
);
CREATE TABLE "session" (
  "id" TEXT PRIMARY KEY NOT NULL,
  "expiresAt" DATE NOT NULL,
  "token" TEXT NOT NULL UNIQUE,
  "createdAt" DATE NOT NULL,
  "updatedAt" DATE NOT NULL,
  "ipAddress" TEXT,
  "userAgent" TEXT,
  "userId" TEXT NOT NULL REFERENCES "user" ("id") ON DELETE CASCADE
);
CREATE INDEX "session_userId_idx" ON "session" ("userId");
CREATE TABLE "account" (
  "id" TEXT PRIMARY KEY NOT NULL,
  "accountId" TEXT NOT NULL,
  "providerId" TEXT NOT NULL,
  "userId" TEXT NOT NULL REFERENCES "user" ("id") ON DELETE CASCADE,
  "accessToken" TEXT,
  "refreshToken" TEXT,
  "idToken" TEXT,
  "accessTokenExpiresAt" DATE,
  "refreshTokenExpiresAt" DATE,
  "scope" TEXT,
  "password" TEXT,
  "createdAt" DATE NOT NULL,
  "updatedAt" DATE NOT NULL
);
CREATE INDEX "account_userId_idx" ON "account" ("userId");
CREATE TABLE "verification" (
  "id" TEXT PRIMARY KEY NOT NULL,
  "identifier" TEXT NOT NULL,
  "value" TEXT NOT NULL,
  "expiresAt" DATE NOT NULL,
  "createdAt" DATE NOT NULL,
  "updatedAt" DATE NOT NULL
);
CREATE INDEX "verification_identifier_idx" ON "verification" ("identifier");
CREATE TABLE "rateLimit" (
  "id" TEXT PRIMARY KEY NOT NULL,
  "key" TEXT NOT NULL UNIQUE,
  "count" INTEGER NOT NULL,
  "lastRequest" BIGINT NOT NULL
);

-- When each address was last written to, so nobody can flood a mailbox or use up the day's emails
CREATE TABLE mails (email TEXT NOT NULL, ts INTEGER NOT NULL);
CREATE INDEX mails_email ON mails (email, ts);

-- Who may review businesses. Nothing in the app writes here; docs/accounts.md says how to add someone.
CREATE TABLE admins (user_id TEXT PRIMARY KEY NOT NULL REFERENCES "user" ("id") ON DELETE CASCADE);

-- Who may read and change what is decided in src/shop.ts, which also checks the text that comes in.
CREATE TABLE businesses (
  id TEXT PRIMARY KEY NOT NULL,
  owner TEXT NOT NULL REFERENCES "user" ("id") ON DELETE CASCADE,
  name TEXT NOT NULL CHECK (length(trim(name)) BETWEEN 2 AND 40),
  tagline TEXT NOT NULL DEFAULT '' CHECK (length(tagline) <= 60),
  about TEXT NOT NULL DEFAULT '' CHECK (length(about) <= 600),
  color TEXT NOT NULL DEFAULT '#e5383b' CHECK (length(color) = 7),
  category TEXT NOT NULL DEFAULT '' CHECK (length(category) <= 20),
  logo_path TEXT,
  phone TEXT NOT NULL DEFAULT '' CHECK (length(phone) <= 20),
  email TEXT NOT NULL DEFAULT '' CHECK (length(email) <= 120),
  website TEXT NOT NULL DEFAULT '' CHECK (length(website) <= 200),
  instagram TEXT NOT NULL DEFAULT '' CHECK (length(instagram) <= 30),
  -- Only the owner and admins see these
  contact_name TEXT NOT NULL DEFAULT '' CHECK (length(contact_name) <= 80),
  address TEXT NOT NULL DEFAULT '' CHECK (length(address) <= 200),
  -- Set by admins only
  status TEXT NOT NULL DEFAULT 'pending' CHECK (status IN ('pending', 'approved', 'rejected', 'suspended')),
  -- 1 to 29 are the market tents, 30 is the cafe and not for rent, 31 to 56 are the stores in Ramhlun North
  stall INTEGER UNIQUE CHECK (stall BETWEEN 1 AND 56),
  note TEXT NOT NULL DEFAULT '' CHECK (length(note) <= 300),
  created_at TEXT NOT NULL,
  updated_at TEXT NOT NULL,
  CHECK (stall IS NULL OR status = 'approved')
);
CREATE INDEX businesses_owner ON businesses (owner);

CREATE TABLE products (
  id TEXT PRIMARY KEY NOT NULL,
  business TEXT NOT NULL REFERENCES businesses (id) ON DELETE CASCADE,
  name TEXT NOT NULL CHECK (length(trim(name)) BETWEEN 1 AND 60),
  about TEXT NOT NULL DEFAULT '' CHECK (length(about) <= 240),
  price_paise INTEGER CHECK (price_paise BETWEEN 0 AND 100000000),
  image_path TEXT,
  available INTEGER NOT NULL DEFAULT 1 CHECK (available IN (0, 1)),
  cta_kind TEXT CHECK (cta_kind IN ('link', 'call', 'whatsapp')),
  cta_label TEXT NOT NULL DEFAULT '' CHECK (length(cta_label) <= 24),
  cta_url TEXT NOT NULL DEFAULT '' CHECK (length(cta_url) <= 300),
  created_at TEXT NOT NULL
);
CREATE INDEX products_business ON products (business);

-- Business decisions made from Telegram
CREATE TABLE telegram_business_reviews (
  id INTEGER PRIMARY KEY AUTOINCREMENT,
  business_id TEXT NOT NULL REFERENCES businesses (id) ON DELETE CASCADE,
  owner TEXT NOT NULL,
  previous_status TEXT NOT NULL,
  new_status TEXT NOT NULL CHECK (new_status IN ('approved', 'rejected')),
  stall INTEGER,
  reviewer_telegram_id INTEGER NOT NULL,
  created_at TEXT NOT NULL
);
