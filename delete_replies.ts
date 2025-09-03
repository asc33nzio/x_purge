import { chromium } from 'playwright';

async function deleteTweets(limit: number) {
	const NO_PROGRESS_MS = Number(process.env.NO_PROGRESS_MS || 15000);
	const CHECK_INTERVAL_MS = 1000;

	const browser = await chromium.launch({ headless: false });
	const context = await browser.newContext({
		storageState: 'auth.json',
		viewport: { width: 500, height: 950 },
		deviceScaleFactor: 3,
		isMobile: true,
		hasTouch: true,
	});
	const page = await context.newPage();

	await page.goto('https://x.com/925_grind/with_replies');
	await page.waitForTimeout(3000);

	let deleted = 0;
	const processedTweets = new Set<string>();

	//! WATCHDOG
	let lastProgressTs = Date.now();
	let shouldStop = false;
	const watcher = setInterval(() => {
		if (Date.now() - lastProgressTs >= NO_PROGRESS_MS) {
			console.log(`⏸ No progress made for ${NO_PROGRESS_MS / 1000}s — stopping execution so purge can rotate`);
			shouldStop = true;
			clearInterval(watcher);
		}
	}, CHECK_INTERVAL_MS);

	try {
		while (deleted < limit && !shouldStop) {
			const tweets = await page.$$('article[data-testid="tweet"]');

			if (tweets.length === 0) {
				console.log('⚠️ No tweets found on this screen.');
				break;
			}

			let foundNew = false;

			for (const tweet of tweets) {
				if (deleted >= limit || shouldStop) break;

				const id = await tweet.getAttribute('data-tweet-id') || crypto.randomUUID();
				const key = id || (await tweet.innerText()).slice(0, 50);

				if (processedTweets.has(key)) continue;
				processedTweets.add(key);
				foundNew = true;

				try {
					const moreBtn = await tweet.$(
						'svg[viewBox="0 0 24 24"] path[d="M3 12c0-1.1.9-2 2-2s2 .9 2 2-.9 2-2 2-2-.9-2-2zm9 2c1.1 0 2-.9 2-2s-.9-2-2-2-2 .9-2 2 .9 2 2 2zm7 0c1.1 0 2-.9 2-2s-.9-2-2-2-2 .9-2 2 .9 2 2 2z"]'
					);
					if (!moreBtn) continue;

					const caretButton = await moreBtn.evaluateHandle((svg) =>
						(svg as Element).closest("div[role='button'], button[role='button']")
					);
					if (caretButton) {
						await (caretButton as any).click();
					} else {
						await moreBtn.click().catch(() => {});
					}

					await page.waitForTimeout(500);

					const deleteBtn = await page.$('div[role="menuitem"]:has-text("Delete")');
					if (!deleteBtn) {
						await page.keyboard.press('Escape');
						continue;
					}

					await deleteBtn.click();
					await page.waitForTimeout(500);

					const confirmBtn = page.locator('button[data-testid="confirmationSheetConfirm"]');
					await confirmBtn.waitFor({ state: 'visible', timeout: 5000 });
					await confirmBtn.click({ force: true });

					deleted++;
					lastProgressTs = Date.now();

					console.log(`🗑 Deleted tweet #${deleted}`);
					await page.waitForTimeout(1500);
				} catch (err) {
					console.error('❌ Error deleting tweet:', err);
				}
			}

			if (shouldStop) break;

			if (!foundNew) {
				await page.evaluate(() => window.scrollBy(0, window.innerHeight * 2));
				await page.waitForTimeout(2000);
			}
		}
	} finally {
		clearInterval(watcher);
		try {
			await page.waitForTimeout(300);
			await browser.close();
		} catch (e) {}
		console.log(`✅ Finished deleting ${deleted} tweets.`);
	}
}

const arg = process.argv[2];
const limit = arg ? parseInt(arg, 10) : 1000;
deleteTweets(limit).catch((e) => {
	console.error('Fatal:', e);
	process.exit(1);
});
