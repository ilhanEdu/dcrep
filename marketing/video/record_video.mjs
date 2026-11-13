import { chromium } from 'playwright';
import { execSync } from 'child_process';
import fs from 'fs';

(async () => {
  console.log("Launching browser...");
  const browser = await chromium.launch();
  const context = await browser.newContext({
    recordVideo: { dir: './', size: { width: 450, height: 800 } },
    viewport: { width: 450, height: 800 }
  });
  const page = await context.newPage();
  
  console.log("Navigating to scene...");
  await page.goto('file:///Users/amanali/Downloads/dcRep/video-scene.html');
  console.log("Waiting 4 seconds for animation...");
  await page.waitForTimeout(4000);
  
  await context.close();
  await browser.close();

  // Find the generated webm file
  const files = fs.readdirSync('./').filter(f => f.endsWith('.webm'));
  if (files.length > 0) {
    const webmFile = files[0];
    console.log(`Converting ${webmFile} to MP4...`);
    execSync(`ffmpeg -i ${webmFile} -c:v libx264 -pix_fmt yuv420p dcrep_video_ad_round.mp4 -y`);
    console.log("Done! MP4 generated.");
    // Cleanup webm
    fs.unlinkSync(webmFile);
  } else {
    console.error("No webm file was generated.");
  }
})();
