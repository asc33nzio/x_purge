import { chromium } from 'playwright';

async function unlikeTweets(limit: number) {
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

	await page.goto('https://x.com/925_grind/likes');
	await page.waitForTimeout(3000);

	let unliked = 0;
	const processed = new Set<string>();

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
		while (unliked < limit && !shouldStop) {
			const tweets = await page.$$('article[data-testid="tweet"]');
			if (tweets.length === 0) {
				console.log('⚠️ No liked tweets found on this screen.');
				break;
			}

			let foundNew = false;

			for (const tweet of tweets) {
				if (unliked >= limit || shouldStop) break;

				const key = (await tweet.getAttribute('data-tweet-id')) || (await tweet.innerText()).slice(0, 50);
				if (processed.has(key)) continue;
				processed.add(key);
				foundNew = true;

				try {
					const unlikeBtn = await tweet.$('button[data-testid="unlike"]');
					if (!unlikeBtn) continue;

					await unlikeBtn.scrollIntoViewIfNeeded();
					await page.waitForTimeout(200);

					await unlikeBtn.click().catch(() => {});

					unliked++;
					lastProgressTs = Date.now();

					console.log(`💔 Unliked tweet #${unliked}`);
					await page.waitForTimeout(1000);
				} catch (err) {
					console.error('❌ Error unliking tweet:', err);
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
		console.log(`✅ Finished unliking ${unliked} tweets.`);
	}
}

const arg = process.argv[2];
const limit = arg ? parseInt(arg, 10) : 1000;
unlikeTweets(limit).catch((e) => {
	console.error('Fatal:', e);
	process.exit(1);
});
