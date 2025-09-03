import fs from 'fs/promises';
import path from 'path';
import readline from 'readline';

const FILES_TO_PATCH = ['delete.ts', 'delete_replies.ts', 'delete_retweets.ts', 'delete_likes.ts'];

function prompt(question: string) {
	const rl = readline.createInterface({ input: process.stdin, output: process.stdout });
	return new Promise<string>((resolve) =>
		rl.question(question, (ans) => {
			rl.close();
			resolve(ans);
		})
	);
}

function extractUsername(input: string): string | null {
	input = input.trim();
	const urlMatch = input.match(/^(?:https?:\/\/)?(?:www\.)?x\.com\/([A-Za-z0-9_]{1,15})\/?/i);
	if (urlMatch) return urlMatch[1];
	const nameMatch = input.match(/^([A-Za-z0-9_]{1,15})$/);
	if (nameMatch) return nameMatch[1];
	return null;
}

async function fileExists(p: string) {
	try {
		await fs.access(p);
		return true;
	} catch {
		return false;
	}
}

async function main() {
	const raw = (
		await prompt('Enter your X username or full profile URL (example: 925_grind or https://x.com/john_doe): ')
	).trim();
	const username = extractUsername(raw);

	if (!username) {
		console.error('Invalid username or URL. Username must be 1-15 characters, letters/digits/underscore only.');
		process.exit(1);
	}

	console.log(`Using username: ${username}`);

	const repoRoot = process.cwd();
	const results: Array<{ file: string; replaced: number; skipped?: boolean; missing?: boolean }> = [];

	const hostRegex = /(https?:\/\/x\.com\/)([A-Za-z0-9_]{1,15})/gi;

	for (const filename of FILES_TO_PATCH) {
		const filePath = path.resolve(repoRoot, filename);
		if (!(await fileExists(filePath))) {
			results.push({ file: filename, replaced: 0, missing: true });
			continue;
		}

		const original = await fs.readFile(filePath, 'utf-8');

		const matches = [...original.matchAll(hostRegex)];
		if (matches.length === 0) {
			results.push({ file: filename, replaced: 0, skipped: true });
			continue;
		}

		const patched = original.replace(hostRegex, (_m, prefix) => `${prefix}${username}`);

		const bakPath = filePath + '.bak';
		await fs.writeFile(bakPath, original, { encoding: 'utf-8' });

		await fs.writeFile(filePath, patched, { encoding: 'utf-8' });

		results.push({ file: filename, replaced: matches.length });
	}

	console.log('\nPatch summary:');
	for (const r of results) {
		if (r.missing) {
			console.log(`  - ${r.file}: NOT FOUND (skipped)`);
		} else if (r.skipped) {
			console.log(`  - ${r.file}: no x.com/<username> occurrences found (left unchanged)`);
		} else {
			console.log(`  - ${r.file}: replaced ${r.replaced} occurrence(s). backup: ${r.file}.bak`);
		}
	}

	console.log('\n Username set successfully.');
}

main().catch((err) => {
	console.error('Fatal:', err);
	process.exit(1);
});
