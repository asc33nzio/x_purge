import { chromium } from 'playwright';
import readline from 'readline';
import fs from 'fs';

function waitForEnter(prompt: string) {
	const rl = readline.createInterface({ input: process.stdin, output: process.stdout });
	return new Promise<void>((resolve) => {
		rl.question(prompt, () => {
			rl.close();
			resolve();
		});
	});
}

async function saveSession() {
	try {
		const browser = await chromium.launch({ headless: false });
		const context = await browser.newContext();
		const page = await context.newPage();

		await page.goto('https://x.com/login');
		console.log('👉 Please log in manually in the opened browser...');

		await waitForEnter('✅ Press ENTER here once you are logged in...\n');

		const url = page.url();
		if (url.includes('/login'))
			console.warn('⚠️ Still on login page — auth.json will reflect current (not-logged-in) state.');

		const outPath = 'auth.json';
		await context.storageState({ path: outPath });
		if (fs.existsSync(outPath)) {
			console.log(`✅ Session saved to ${outPath}`);
		} else {
			console.error('❌ Failed to write auth.json (file not found after storageState).');
		}

		await browser.close();
	} catch (err) {
		console.error('❌ Script failed:', err);
	}
}

saveSession();
