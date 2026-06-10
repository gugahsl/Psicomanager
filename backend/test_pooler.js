const { Client } = require('pg');
const regions = ['us-east-1', 'us-east-2', 'us-west-1', 'us-west-2', 'eu-west-1', 'eu-west-2', 'eu-central-1', 'ap-southeast-1', 'ap-southeast-2', 'ap-northeast-1', 'sa-east-1', 'ca-central-1'];

async function test() {
  for (let r of regions) {
    const host = `aws-0-${r}.pooler.supabase.com`;
    console.log('Testing', host);
    try {
      const c = new Client({
        connectionString: `postgresql://postgres.ryfzilnfhkrsbaezycfq:ubGPpH7nOczqTZXU@${host}:6543/postgres`,
        ssl: { rejectUnauthorized: false }
      });
      await c.connect();
      console.log('SUCCESS:', host);
      await c.end();
      return;
    } catch(e) {
      console.log(host, e.message);
    }
  }
  console.log('All failed');
}
test();
