import { spawn } from 'child_process';
import path from 'path';

type RunnerResult = { processed: number; stdout: string; stderr: string };

function runScript(scriptFile: string, batchSize: number, timeoutMs = 5 * 60_000): Promise<RunnerResult> {
	return new Promise((resolve, reject) => {
		const cmd = 'npx';
		const args = ['ts-node', scriptFile, String(batchSize)];
		const child = spawn(cmd, args, { shell: true, cwd: process.cwd() });

		let stdout = '';
		let stderr = '';
		let finished = false;

		const to = setTimeout(() => {
			if (!finished) {
				child.kill('SIGKILL');
				reject(new Error(`Script timed out after ${timeoutMs / 1000}s: ${scriptFile}`));
			}
		}, timeoutMs);

		child.stdout?.on('data', (chunk: Buffer) => {
			const txt = chunk.toString();
			process.stdout.write(txt);
			stdout += txt;
		});

		child.stderr?.on('data', (chunk: Buffer) => {
			const txt = chunk.toString();
			process.stderr.write(txt);
			stderr += txt;
		});

		child.on('error', (err) => {
			clearTimeout(to);
			finished = true;
			reject(err);
		});

		child.on('close', (code, signal) => {
			clearTimeout(to);
			finished = true;
			const combined = stdout + '\n' + stderr;
			const finishedRegexes = [
				/Finished (?:deleting|removing|unliking|Finished).+?(\d+)/gi,
				/Finished.+?(\d+)/gi,
				/Deleted tweet #(\d+)/gi,
				/Removed retweet #(\d+)/gi,
				/Unliked tweet #(\d+)/gi,
			];

			let processed = 0;
			for (const rx of finishedRegexes) {
				let match: RegExpExecArray | null;
				while ((match = rx.exec(combined)) !== null) {
					const n = parseInt(match[1], 10);
					if (!Number.isNaN(n)) processed = Math.max(processed, n);
				}
			}

			if (processed === 0) {
				if (
					/No more tweets found|No more liked tweets found|No more tweets found on this screen|No more tweets/i.test(
						combined
					)
				)
					processed = 0;

				const fallback = combined.match(/✅.*?(\d+)/);
				if (fallback && fallback[1]) processed = parseInt(fallback[1], 10) || 0;
			}

			resolve({ processed, stdout, stderr });
		});
	});
}

function sleep(ms: number) {
	return new Promise((res) => setTimeout(res, ms));
}

async function purgeLoop() {
	const scripts = [
		path.resolve(process.cwd(), 'delete.ts'),
		path.resolve(process.cwd(), 'delete_replies.ts'),
		path.resolve(process.cwd(), 'delete_retweets.ts'),
		path.resolve(process.cwd(), 'delete_likes.ts'),
	];

	const scriptNames = ['delete', 'delete_replies', 'delete_retweets', 'delete_likes'];

	//? config
	const batchSize = Number(process.env.PURGE_BATCH_SIZE || 200);
	const quietPauseMs = Number(process.env.PURGE_PAUSE_MS || 2500);
	const rotatePauseMs = Number(process.env.PURGE_ROTATE_PAUSE_MS || 2500);

	console.log(`Starting purge loop (batchSize=${batchSize}, quietPause=${quietPauseMs}ms)`);

	let idx = 0;

	while (true) {
		const scriptPath = scripts[idx];
		const name = scriptNames[idx];

		console.log(`\n--- Running ${name} (batch ${batchSize}) ---`);
		let result: RunnerResult;
		try {
			result = await runScript(scriptPath, batchSize);
		} catch (err) {
			console.error(`Script ${name} failed to run:`, err);
			idx = (idx + 1) % scripts.length;
			await sleep(rotatePauseMs);
			continue;
		}

		const processed = result.processed;
		console.log(`--> ${name} processed (parsed) = ${processed}`);

		if (processed > 0) {
			console.log(`${name}: made progress (${processed}). Running again after ${quietPauseMs}ms...`);
			await sleep(quietPauseMs);
			continue;
		} else {
			console.log(`${name}: no results returned. Rotating to next script...`);
			idx = (idx + 1) % scripts.length;
			await sleep(rotatePauseMs);
			continue;
		}
	}
}

process.on('SIGINT', () => {
	console.log('\nReceived SIGINT — stopping purge.');
	process.exit(0);
});

process.on('SIGTERM', () => {
	console.log('\nReceived SIGTERM — stopping purge.');
	process.exit(0);
});

purgeLoop().catch((err) => {
	console.error('Purge loop crashed:', err);
	process.exit(1);
});
