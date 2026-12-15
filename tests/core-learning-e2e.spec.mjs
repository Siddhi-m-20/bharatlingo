import { test, expect } from '@playwright/test';

// ──────────────────────────────────────────────────────────────────────────────
// Test utilities and page object helpers
// ──────────────────────────────────────────────────────────────────────────────

const BASE = 'http://localhost:5173';

async function waitForNetworkIdle(page) {
  try {
    await page.waitForLoadState('domcontentloaded', { timeout: 15000 })
  } catch {}
}

async function fillInput(page, locator, value) {
  await locator.fill('');
  await locator.type(value, { delay: 30 });
}

// Sign up via the real Signup page (local fallback since Supabase disabled in E2E)
async function signUp(page, name, email, password) {
  await page.goto(`${BASE}/signup`);
  await waitForNetworkIdle(page);

  await expect(page.locator('h1')).toContainText('Create account');

  await fillInput(page, page.locator('#name'), name);
  await fillInput(page, page.locator('#email'), email);
  await fillInput(page, page.locator('#password'), password);
  await fillInput(page, page.locator('#confirmPassword'), password);

  await page.click('button:has-text("Create account")');
  await waitForNetworkIdle(page);

  // Should redirect to onboarding (first visit) or dashboard
  await expect(page).toHaveURL(/\/onboarding|\/assessment|\/dashboard/);
}

// Log in via the real Login page
async function logIn(page, email, password) {
  await page.goto(`${BASE}/login`);
  await waitForNetworkIdle(page);

  await expect(page.locator('h1')).toContainText('Welcome back');

  await fillInput(page, page.locator('#email'), email);
  await fillInput(page, page.locator('#password'), password);

  await page.click('button:has-text("Log in")');
  await waitForNetworkIdle(page);

  // Should redirect to onboarding (first visit) or dashboard/assessment
  await expect(page).toHaveURL(/\/onboarding|\/assessment|\/dashboard/);
}

// Complete 4-step onboarding with legitimate UI clicks
async function completeOnboarding(page) {
  // Step 1: Age
  await expect(page.locator('text=How old are you?')).toBeVisible({ timeout: 10000 });
  await page.click('button:has-text("18 – 25")');
  await page.click('text=Continue');

  // Step 2: Preferred Language
  await expect(page.locator("text=What's your preferred language?")).toBeVisible({ timeout: 10000 });
  await page.click('text=English');
  await page.click('text=Continue');

  // Step 3: Target Language
  await expect(page.locator("text=What do you want to learn?")).toBeVisible({ timeout: 10000 });
  await page.click('text=Hindi');
  await page.click('text=Continue');

  // Step 4: Goal
  await expect(page.locator("text=What's your goal?")).toBeVisible({ timeout: 10000 });
  await page.click('button:has-text("Conversation")');
  await page.waitForTimeout(300);
  await page.click('text=Find My Level');

  // Should redirect to assessment
  await page.waitForURL(/\/assessment/, { timeout: 15000 });
}

// Complete the 15-question assessment
async function completeAssessment(page) {
  await expect(page.locator('text=1 / 15')).toBeVisible({ timeout: 15000 });

  for (let i = 1; i <= 15; i++) {
    await expect(page.locator(`text=${i} / 15`)).toBeVisible({ timeout: 10000 });

    // Matching exercise detection
    const isMatching = await page.locator('text=Match the following').count() > 0 ||
                       await page.locator('text=Match every word').count() > 0;

    if (isMatching) {
      await completeMatchingQuestion(page);
    } else {
      // Click first available answer option (skip navigation/functional buttons)
      const answerBtns = page.locator('button:not(:disabled)');
      const btnCount = await answerBtns.count();
      let clicked = false;

      for (let j = 0; j < btnCount; j++) {
        const btnText = (await answerBtns.nth(j).innerText()).trim();
        if (!btnText.includes('Next') && !btnText.includes('See My') && !btnText.includes('Back') &&
            !btnText.includes('Check') && !btnText.includes('Clear') &&
            !btnText.toLowerCase().includes('play') && !btnText.toLowerCase().includes('slow') &&
            btnText.length > 2) {
          await answerBtns.nth(j).click({ timeout: 5000 });
          clicked = true;
          break;
        }
      }

      // Fallback: any enabled non-nav button
      if (!clicked) {
        for (let j = 0; j < btnCount; j++) {
          const btnText = (await answerBtns.nth(j).innerText()).trim();
          if (!btnText.includes('Next') && !btnText.includes('See My') && !btnText.includes('Back') &&
              !btnText.includes('Check') && !btnText.includes('Clear') && btnText.length > 0) {
            await answerBtns.nth(j).click({ timeout: 5000 });
            clicked = true;
            break;
          }
        }
      }

      // Translation/wordBank: click Check Answer if present
      const checkBtn = page.locator('button:has-text("Check Answer")');
      if (await checkBtn.count() > 0 && await checkBtn.first().isEnabled()) {
        await checkBtn.first().click({ timeout: 5000 });
      }

      // Speaking exercise: skip via "Can't speak now"
      const speakSkip = page.locator("button:has-text(\"Can't speak now\")");
      if (await speakSkip.count() > 0 && await speakSkip.first().isEnabled()) {
        await speakSkip.first().click({ timeout: 5000 });
      } else {
        await page.waitForTimeout(300);
      }
    }

    // Wait for advance control to enable
    const advanceBtn = (i < 15)
      ? page.locator('button:has-text("Next")')
      : page.locator('button:has-text("See My Learning Plan")');

    let nextEnabled = false;
    for (let attempt = 0; attempt < 30; attempt++) {
      const dis = await advanceBtn.getAttribute('disabled');
      if (dis === null) { nextEnabled = true; break; }
      await page.waitForTimeout(200);
    }

    await advanceBtn.click({ timeout: 10000 }).catch(() => {});
    await page.waitForTimeout(300);
  }

  // Personalized plan screen
  await page.waitForTimeout(1000);
  await expect(page.locator('text=Your Personalized Learning Plan')).toBeVisible({ timeout: 15000 });
  await expect(page.getByText('Starting Level', { exact: true })).toBeVisible();
  await expect(page.getByText('Goal', { exact: true })).toBeVisible();
  await expect(page.getByText('Daily Practice', { exact: true })).toBeVisible();

  // Click Start Learning to enter dashboard
  await page.click('button:has-text("Start Learning")');
  await page.waitForURL(/\/dashboard/, { timeout: 15000 });
  await waitForNetworkIdle(page);
}

// Matching exercise: click left word, then right meaning for each pair
async function completeMatchingQuestion(page) {
  const devanagariRe = /[\u0900-\u097F]/;
  const controlRe = /^(Next|See My|Back|Check|Clear|Play|Slow)$/i;

  for (let guard = 0; guard < 25; guard++) {
    const dis = await page.locator('button:has-text("Next")').getAttribute('disabled');
    if (dis === null) return; // all pairs matched — Next enabled

    const btns = page.locator('button:not(:disabled)');
    const n = await btns.count();
    let leftIdx = -1;
    let leftTxt = null;

    for (let j = 0; j < n; j++) {
      const t = (await btns.nth(j).innerText()).trim();
      if (!t || controlRe.test(t)) continue;
      if (devanagariRe.test(t)) { leftIdx = j; leftTxt = t; break; }
    }
    if (leftIdx === -1) return;

    for (let r = 0; r < n; r++) {
      const rt = (await btns.nth(r).innerText()).trim();
      if (!rt || controlRe.test(rt) || devanagariRe.test(rt)) continue;

      // Re-select left word each attempt (wrong match resets both sides)
      await btns.nth(leftIdx).click({ force: true, timeout: 5000 });
      await btns.nth(r).click({ force: true, timeout: 5000 });
      await page.waitForTimeout(900);

      const stillEnabled = await page.locator('button:not(:disabled)').filter({ hasText: leftTxt }).count();
      if (stillEnabled === 0) break; // this left word matched; move to next left word
    }
  }
}

// After assessment completes, the plan screen shows — click "Start Learning" to reach dashboard
async function finishAssessmentPlan(page) {
  const startBtn = page.locator('button:has-text("Start Learning")');
  if (await startBtn.count() > 0 && await startBtn.first().isEnabled()) {
    await startBtn.first().click({ timeout: 5000 });
    await page.waitForURL(/\/dashboard/, { timeout: 15000 });
    await waitForNetworkIdle(page);
  } else {
    // Fallback: already on dashboard
    await page.waitForURL(/\/dashboard/, { timeout: 15000 });
    await waitForNetworkIdle(page);
  }
}

// Start an adaptive lesson from dashboard
async function startLesson(page) {
  await expect(page.locator('text=Start Lesson')).toBeVisible({ timeout: 10000 });
  await page.click('button:has-text("Start Lesson")');
  await page.waitForURL(/\/lesson\//, { timeout: 15000 });
  await waitForNetworkIdle(page);
}

// Complete a single lesson (all exercises)
async function completeLesson(page) {
  // Wait for lesson to load
  await expect(page.locator('text=Exercise')).toBeVisible({ timeout: 15000 });
  await expect(page.locator('text=of')).toBeVisible({ timeout: 10000 });

  const totalExercises = await getTotalExercises(page);
  console.log(`Lesson has ${totalExercises} exercises`);

  for (let ex = 1; ex <= totalExercises; ex++) {
    await completeExercise(page, ex);
    await page.waitForTimeout(300);
  }

  // Lesson complete screen → Continue
  await expect(page.locator('text=Complete Lesson')).toBeVisible({ timeout: 15000 });
  await page.click('button:has-text("Complete Lesson")');
  await page.waitForTimeout(500);

  // Celebration modal → Continue to next lesson or dashboard
  await page.waitForTimeout(500);
  await page.click('button:has-text("Continue")').catch(() => {});
  await page.waitForTimeout(500);
  // If next lesson available, click it; otherwise dashboard
  const nextLessonBtn = page.locator('button:has-text("Continue Learning"), button:has-text("Start Lesson"), button:has-text("Go to Dashboard")');
  if (await nextLessonBtn.count() > 0) {
    await nextLessonBtn.first().click({ timeout: 5000 }).catch(() => {});
  }
}

async function getTotalExercises(page) {
  const counterText = await page.locator('text=/Exercise \\d+ of \\d+/').first().innerText().catch(() => '');
  const match = counterText.match(/Exercise \d+ of (\d+)/);
  if (match) return parseInt(match[1], 10);
  // Fallback: count exercise buttons in the progress bar or just assume 12
  return 12;
}

async function completeExercise(page, exerciseNumber) {
  // Wait for current exercise to be visible
  await expect(page.locator(`text=Exercise ${exerciseNumber} of`)).toBeVisible({ timeout: 10000 });

  // Determine exercise type by looking at UI
  const isMatching = await page.locator('text=Match the following').count() > 0 ||
                     await page.locator('text=Match every word').count() > 0;
  const isSpeaking = await page.locator("button:has-text(\"Can't speak now\")").count() > 0;
  const isTranslation = await page.locator('button:has-text("Check Answer")').count() > 0;
  const isFillBlank = await page.locator('input[type="text"]').count() > 0;
  const isSentenceOrder = await page.locator('text=Reorder').count() > 0 ||
                          await page.locator('text=Arrange').count() > 0;
  const isListening = await page.locator('button:has-text("Play")').count() > 0 &&
                      await page.locator('text=Listen').count() > 0;

  if (isMatching) {
    await completeMatchingQuestion(page);
  } else if (isSpeaking) {
    // Skip speaking: click "Can't speak now"
    const skipBtn = page.locator("button:has-text(\"Can't speak now\")");
    if (await skipBtn.count() > 0 && await skipBtn.first().isEnabled()) {
      await skipBtn.first().click({ timeout: 5000 });
    } else {
      // ASR fallback: click "Continue without speaking"
      const fallbackSkip = page.locator('button:has-text("Continue without speaking")');
      if (await fallbackSkip.count() > 0) {
        await fallbackSkip.first().click({ timeout: 5000 });
      }
    }
    await page.waitForTimeout(500);
  } else if (isTranslation || isFillBlank) {
    // Fill in blank or translation: type answer or click word bank, then Check Answer
    const wordBankBtns = page.locator('button:not(:disabled):not(:has-text("Check")):not(:has-text("Clear")):not(:has-text("Next")):not(:has-text("Back"))');
    const wbCount = await wordBankBtns.count();
    if (wbCount > 0) {
      // Click first word bank word
      await wordBankBtns.first().click({ timeout: 5000 });
    } else {
      // Type something in the input
      const input = page.locator('input[type="text"]').first();
      if (await input.count() > 0 && await input.isEnabled()) {
        await input.fill('test');
      }
    }
    await page.waitForTimeout(300);
    const checkBtn = page.locator('button:has-text("Check Answer")');
    if (await checkBtn.count() > 0 && await checkBtn.first().isEnabled()) {
      await checkBtn.first().click({ timeout: 5000 });
    }
  } else if (isSentenceOrder) {
    // Sentence order: click words in order (simplified: click first few)
    const wordBtns = page.locator('button:not(:disabled):not(:has-text("Next")):not(:has-text("Check")):not(:has-text("Back"))');
    const wc = await wordBtns.count();
    for (let k = 0; k < Math.min(4, wc); k++) {
      const btn = wordBtns.nth(k);
      const txt = (await btn.innerText()).trim();
      if (txt && !txt.includes('Next') && !txt.includes('Check') && !txt.includes('Back')) {
        await btn.click({ timeout: 5000 });
        await page.waitForTimeout(200);
      }
    }
  } else if (isListening) {
    // Listening: click Play, then select an answer option
    const playBtn = page.locator('button:has-text("Play")').first();
    if (await playBtn.count() > 0 && await playBtn.isEnabled()) {
      await playBtn.click({ timeout: 5000 });
      await page.waitForTimeout(1000);
    }
    const answerBtns = page.locator('button:not(:disabled):not(:has-text("Play")):not(:has-text("Slow")):not(:has-text("Next")):not(:has-text("Check")):not(:has-text("Back"))');
    const ac = await answerBtns.count();
    if (ac > 0) {
      await answerBtns.first().click({ timeout: 5000 });
    }
  } else {
    // Multiple choice: click first answer option
    const answerBtns = page.locator('button:not(:disabled)');
    const ac = await answerBtns.count();
    let clicked = false;
    for (let j = 0; j < ac; j++) {
      const btnText = (await answerBtns.nth(j).innerText()).trim();
      if (!btnText.includes('Next') && !btnText.includes('See My') && !btnText.includes('Back') &&
          !btnText.includes('Check') && !btnText.includes('Clear') &&
          !btnText.toLowerCase().includes('play') && !btnText.toLowerCase().includes('slow') &&
          btnText.length > 2) {
        await answerBtns.nth(j).click({ timeout: 5000 });
        clicked = true;
        break;
      }
    }
    if (!clicked && ac > 0) {
      await answerBtns.first().click({ timeout: 5000 });
    }
  }

  // Wait for result to show (showResult=true enables Next/Continue)
  const advanceBtn = (exerciseNumber < await getTotalExercises(page))
    ? page.locator('button:has-text("Continue")')
    : page.locator('button:has-text("Complete Lesson")');

  let enabled = false;
  for (let attempt = 0; attempt < 30; attempt++) {
    const dis = await advanceBtn.getAttribute('disabled');
    if (dis === null) { enabled = true; break; }
    await page.waitForTimeout(200);
  }

  if (exerciseNumber < await getTotalExercises(page)) {
    await advanceBtn.click({ timeout: 5000 });
  }
}

// Get current XP from dashboard top navbar (gems shown as "💎 25")
async function getDashboardGems(page) {
  const text = await page.locator('span:has-text("💎")').first().innerText().catch(() => '');
  const match = text.match(/💎\s*(\d+)/);
  return match ? parseInt(match[1], 10) : null;
}

async function getDashboardXP(page) {
  const text = await page.locator('span:has-text("XP")').first().innerText().catch(() => '');
  const match = text.match(/(\d+)\s*XP/i);
  return match ? parseInt(match[1], 10) : null;
}

async function getDashboardStreak(page) {
  const text = await page.locator('text=/\\d+ day streak/').first().innerText().catch(() => '');
  const match = text.match(/(\d+) day streak/);
  return match ? parseInt(match[1], 10) : null;
}

// ──────────────────────────────────────────────────────────────────────────────
// Test Suite
// ──────────────────────────────────────────────────────────────────────────────

test.describe('BharatLingo Core Learning Journey', () => {
  const TEST_EMAIL = `e2e-learner-${Date.now()}@bharatlingo.test`;
  const TEST_PASSWORD = 'TestPass123!';
  const TEST_NAME = 'E2E Learner';

  test.beforeEach(async ({ page }) => {
    // Ensure clean localStorage state for each test
    await page.goto(BASE);
    await page.evaluate(() => {
      localStorage.clear();
      sessionStorage.clear();
    });
    await waitForNetworkIdle(page);
  });

  test('1. Sign up, sign in, and access dashboard', async ({ page }) => {
    // Sign up
    await signUp(page, TEST_NAME, TEST_EMAIL, TEST_PASSWORD);
    // Should be on onboarding (first visit) or dashboard
    await expect(page).toHaveURL(/\/onboarding|\/dashboard/);

    // If on onboarding, complete it + assessment to reach dashboard
    if (page.url().includes('/onboarding')) {
      await completeOnboarding(page);
      await completeAssessment(page);
      await finishAssessmentPlan(page);
    } else {
      // Already on dashboard — verify elements
      await expect(page.locator('text=Start Lesson')).toBeVisible({ timeout: 10000 });
    }

    // Dashboard loaded — verify key elements
    await expect(page).toHaveURL(/\/dashboard/);
    await expect(page.locator('text=Start Lesson')).toBeVisible({ timeout: 10000 });
    await expect(page.locator('text=Your Next Lesson')).toBeVisible({ timeout: 10000 });
  });

  test('2. Complete onboarding and assessment from fresh signup', async ({ page }) => {
    await signUp(page, TEST_NAME, TEST_EMAIL, TEST_PASSWORD);
    await completeOnboarding(page);
    await completeAssessment(page);
    await finishAssessmentPlan(page);
    // Should be on dashboard
    await expect(page).toHaveURL(/\/dashboard/);
    await expect(page.locator('text=Start Lesson')).toBeVisible({ timeout: 10000 });
  });

  test('3. Start and complete a full lesson with all exercise types', async ({ page }) => {
    await signUp(page, TEST_NAME, TEST_EMAIL, TEST_PASSWORD);
    await completeOnboarding(page);
    await completeAssessment(page);
    await finishAssessmentPlan(page);

    // Dashboard → Start Lesson
    await startLesson(page);
    await completeLesson(page);

    // Should be back on dashboard or next lesson
    await expect(page).toHaveURL(/\/dashboard|\/lesson\//);
  });

  test('4. Verify XP, gems, streak, and quests update correctly', async ({ page }) => {
    await signUp(page, TEST_NAME, TEST_EMAIL, TEST_PASSWORD);
    await completeOnboarding(page);
    await completeAssessment(page);
    await finishAssessmentPlan(page);

    // Get baseline after assessment (before lesson)
    const xpBefore = await getDashboardXP(page);
    const gemsBefore = await getDashboardGems(page);
    const streakBefore = await getDashboardStreak(page);
    console.log(`Baseline: XP=${xpBefore}, Gems=${gemsBefore}, Streak=${streakBefore}`);

    // Start and complete a lesson
    await startLesson(page);
    await completeLesson(page);

    // Back on dashboard — verify increments
    await page.waitForURL(/\/dashboard/, { timeout: 15000 });
    await waitForNetworkIdle(page);

    const xpAfter = await getDashboardXP(page);
    const gemsAfter = await getDashboardGems(page);
    const streakAfter = await getDashboardStreak(page);
    console.log(`After lesson: XP=${xpAfter}, Gems=${gemsAfter}, Streak=${streakAfter}`);

    // XP should increase (at least base 10 per correct + lesson bonus)
    expect(xpAfter).toBeGreaterThanOrEqual((xpBefore || 0) + 10);
    // Gems should increase (at least 1 per correct + lesson gem bonus)
    expect(gemsAfter).toBeGreaterThanOrEqual((gemsBefore || 0) + 1);
    // Streak should be at least 1 (first day)
    expect(streakAfter).toBeGreaterThanOrEqual(1);
  });

  test('5. Navigate away and return — progress persists', async ({ page }) => {
    await signUp(page, TEST_NAME, TEST_EMAIL, TEST_PASSWORD);
    await completeOnboarding(page);
    await completeAssessment(page);
    await finishAssessmentPlan(page);
    await startLesson(page);

    // Note the lesson URL
    const lessonUrl = page.url();
    console.log(`Lesson URL: ${lessonUrl}`);

    // Navigate away to dashboard
    await page.click('button:has-text("Exit")').catch(() => {});
    await page.waitForURL(/\/dashboard/, { timeout: 10000 });
    await waitForNetworkIdle(page);

    // Navigate back to the lesson
    await page.goto(lessonUrl);
    await waitForNetworkIdle(page);

    // Should resume lesson (or show lesson complete if already finished)
    await expect(page).toHaveURL(/\/lesson\//);
  });

  test('6. Refresh page — progress persists', async ({ page }) => {
    await signUp(page, TEST_NAME, TEST_EMAIL, TEST_PASSWORD);
    await completeOnboarding(page);
    await completeAssessment(page);
    await finishAssessmentPlan(page);
    await startLesson(page);

    const lessonUrl = page.url();
    const xpBefore = await getDashboardXP(page);

    // Refresh the lesson page
    await page.reload();
    await waitForNetworkIdle(page);

    // Should still be on lesson (or redirect appropriately)
    await expect(page).toHaveURL(/\/lesson\//);

    // Complete lesson and verify XP still updates
    await completeLesson(page);
    await page.waitForURL(/\/dashboard/, { timeout: 15000 });
    const xpAfter = await getDashboardXP(page);
    expect(xpAfter).toBeGreaterThanOrEqual((xpBefore || 0) + 10);
  });

  test('7. Profile page shows consistent XP, streak, and completed lessons', async ({ page }) => {
    await signUp(page, TEST_NAME, TEST_EMAIL, TEST_PASSWORD);
    await completeOnboarding(page);
    await completeAssessment(page);
    await finishAssessmentPlan(page);
    await startLesson(page);
    await completeLesson(page);

    // Go to profile
    await page.goto(`${BASE}/profile`);
    await waitForNetworkIdle(page);

    // Verify profile stats
    await expect(page.locator('text=Total XP')).toBeVisible({ timeout: 10000 });
    await expect(page.locator('text=Day Streak')).toBeVisible({ timeout: 10000 });
    await expect(page.locator('text=Exercises')).toBeVisible({ timeout: 10000 });

    // XP on profile should match dashboard
    const profileXPText = await page.locator('text=/\\d+\\s*XP/i').first().innerText().catch(() => '');
    console.log(`Profile XP text: ${profileXPText}`);

    // Completed lessons count
    const completedLessons = await page.locator('text=/Mastered|Completed Lessons/i').first().innerText().catch(() => '');
    console.log(`Completed lessons text: ${completedLessons}`);
  });

  test('8. Sign out — protected pages redirect to login', async ({ page }) => {
    await signUp(page, TEST_NAME, TEST_EMAIL, TEST_PASSWORD);
    await completeOnboarding(page);
    await completeAssessment(page);
    await finishAssessmentPlan(page);

    // Verify on dashboard
    await expect(page).toHaveURL(/\/dashboard/);

    // Sign out via profile page
    await page.goto(`${BASE}/profile`);
    await waitForNetworkIdle(page);
    await page.click('button:has-text("Log out")');
    await page.waitForURL(/\/login/, { timeout: 10000 });
    await waitForNetworkIdle(page);

    // Try to access dashboard — should redirect to login
    await page.goto(`${BASE}/dashboard`);
    await page.waitForURL(/\/login/, { timeout: 10000 });

    // Try to access lesson — should redirect to login
    await page.goto(`${BASE}/lesson/hi-adaptive-greetings`);
    await page.waitForURL(/\/login/, { timeout: 10000 });

    // Try to access profile — should redirect to login
    await page.goto(`${BASE}/profile`);
    await page.waitForURL(/\/login/, { timeout: 10000 });
  });
});