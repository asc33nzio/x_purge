X PURGE

**Prerequisites:**

- Node 16+ (or LTS)

- npm

**First Time Setup:**

1. Install dependencies:
   
   *npm run setup*

2. Install Playwright Chromium:
   
   *npm run setup-chromium*

3. Save auth session (one-time / when expired):
   
   *npm run save-session*
   
   - Browser opens; log into X and complete MFA.
   - When logged in, press ENTER in terminal to save auth.json.

4. Set your username (updates scripts):
   
   *npm run set-username*
   
   - Accepts username (e.g. john_doe) or full URL (https://x.com/john_doe).
   - Creates `.bak` backups for each modified file.

**Available Commands:**

*Automated Purge:*

- Purge Errthang: *npm run purge*

*Modular Commands:*

- Delete posts: *npm run delete*

- Delete posts with replies: *npm run delete-replies*

- Delete retweets: *npm run delete-retweets*

- Delete likes: *npm run delete-likes*

- Stop Execultion: *ctrl + c* (SIGINT)

**Remarks:**

- Default limit arg is 1000 tweets

- You can manually adjust this line in the scripts ```const limit = arg ? parseInt(arg, 10) : 1000;``` and set 1000 to any other number

- You can also run the script and provide an arg instead of running the commands above, by for instance running ```npx ts-node delete.ts 3369```

**Troubleshooting:**

- If browser doesn't open: *npm run setup-chromium*

- If session expired: rerun *npm run save-session* and login again

asc33nzio2025