import { loadEnvConfig } from "@next/env";
import path from "node:path";
import type { NextConfig } from "next";

const cwd = process.cwd().replace(/\\/g, "/");
const repoRoot = cwd.endsWith("/apps/customer") ? path.resolve(process.cwd(), "../..") : process.cwd();
loadEnvConfig(repoRoot);

const nextConfig: NextConfig = {
  agentRules: false,
  serverExternalPackages: ["nodemailer", "pg"],
};

export default nextConfig;
