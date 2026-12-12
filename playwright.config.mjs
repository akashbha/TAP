import {defineConfig} from '@playwright/test';

export default defineConfig({
 testDir:'./tests-e2e',
 timeout:45000,
 retries:process.env.CI?1:0,
 workers:1,
 reporter:process.env.CI?[['github'],['list']]:'list',
 use:{
  baseURL:'http://127.0.0.1:4179',
  headless:true,
  ...(process.env.CI?{launchOptions:{args:['--no-sandbox','--disable-setuid-sandbox']}}:{}),
  ...(process.env.PW_CHANNEL?{channel:process.env.PW_CHANNEL}:{})
 },
 webServer:{
  command:'node tests-e2e/e2e-server.mjs',
  url:'http://127.0.0.1:4179/api/health',
  reuseExistingServer:!process.env.CI,
  timeout:25000
 }
});
