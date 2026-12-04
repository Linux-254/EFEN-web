function cleanEnv(val?: string): string {
  if (!val) return "";
  return val.trim().replace(/^["']|["']$/g, "");
}

export const ENV = {
  appId: cleanEnv(process.env.VITE_APP_ID),
  cookieSecret: cleanEnv(process.env.JWT_SECRET || process.env.COOKIE_SECRET || process.env.SUPABASE_SECRET_KEY),
  adminPin: cleanEnv(
    process.env.EFEN_ADMIN_PIN ||
    process.env.ADMIN_PIN ||
    process.env.ADMIN_PASSWORD ||
    process.env.ONE_TIME_PASSWORD ||
    process.env.OTP ||
    process.env.ADMIN_OTP ||
    process.env.ADMIN_TOKEN ||
    process.env.PIN ||
    process.env.ADMIN_SECRET
  ),
  databaseUrl: cleanEnv(
    process.env.DATABASE_URL ||
    process.env.POSTGRES_URL ||
    process.env.SUPABASE_DATABASE_URL ||
    process.env.POSTGRES_PRISMA_URL ||
    process.env.POSTGRES_URL_NON_POOLING
  ),
  oAuthServerUrl: cleanEnv(process.env.OAUTH_SERVER_URL),
  ownerOpenId: cleanEnv(process.env.OWNER_OPEN_ID),
  isProduction: process.env.NODE_ENV === "production",
  forgeApiUrl: cleanEnv(process.env.BUILT_IN_FORGE_API_URL),
  forgeApiKey: cleanEnv(process.env.BUILT_IN_FORGE_API_KEY),
  supabaseUrl: cleanEnv(process.env.SUPABASE_URL),
  supabasePublishableKey: cleanEnv(process.env.SUPABASE_PUBLISHABLE_KEY),
  supabaseSecretKey: cleanEnv(process.env.SUPABASE_SECRET_KEY),
};
