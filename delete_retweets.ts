import { chromium } from 'playwright';

async function deleteRetweets(limit: number) {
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

	await page.goto('https://x.com/925_grind');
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

				const id = await tweet.getAttribute('data-tweet-id');
				const key = id || (await tweet.innerText()).slice(0, 50);

				if (processedTweets.has(key)) continue;
				processedTweets.add(key);
				foundNew = true;

				try {
					const unretweetBtn = await tweet.$('button[data-testid="unretweet"]');
					if (unretweetBtn) {
						await unretweetBtn.scrollIntoViewIfNeeded();
						await page.waitForTimeout(200);
						await unretweetBtn.click().catch(() => {});
					} else {
						continue;
					}

					try {
						const undoRepostBtn = page.locator('div[data-testid="unretweetConfirm"]');
						await undoRepostBtn.waitFor({ state: 'visible', timeout: 3000 });
						await undoRepostBtn.click().catch(() => {});
					} catch {
						console.log('❌ Confirmation modal failed to trigger');
					}

					deleted++;
					lastProgressTs = Date.now();

					console.log(`↩️ Removed retweet #${deleted}`);
					await page.waitForTimeout(1200);
				} catch (err) {
					console.error('❌ Error removing retweet:', err);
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
		console.log(`✅ Finished removing ${deleted} retweets.`);
	}
}

const arg = process.argv[2];
const limit = arg ? parseInt(arg, 10) : 1000;
deleteRetweets(limit).catch((e) => {
	console.error('Fatal:', e);
	process.exit(1);
});
