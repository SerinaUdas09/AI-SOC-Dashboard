import { chromium } from 'playwright';

async function verifyDashboard() {
  const browser = await chromium.launch({ headless: true });
  const page = await browser.newPage();

  const errors = [];
  const consoleMessages = [];

  page.on('console', msg => {
    consoleMessages.push({ type: msg.type(), text: msg.text() });
    if (msg.type() === 'error') {
      errors.push(msg.text());
      console.log(`[CONSOLE ERROR] ${msg.text()}`);
    }
    if (msg.type() === 'warning') {
      console.log(`[CONSOLE WARN] ${msg.text()}`);
    }
  });

  page.on('pageerror', err => {
    errors.push(err.message);
    console.log(`[PAGE ERROR] ${err.message}`);
  });

  async function navigateAndCheck(path, pageName, checkSelector) {
    console.log(`\n--- Navigating to ${pageName} ---`);
    // Check sidebar state
    const sidebarWidth = await page.locator('aside').boundingBox().catch(() => null);
    console.log(`Sidebar width: ${sidebarWidth ? sidebarWidth.width : 'not found'}`);

    // Try sidebar link first, then any link/button with the text
    const linkLocator = page.locator(`nav a[href="${path}"], a[href="${path}"], button:has-text("${pageName}")`);
    const linkCount = await linkLocator.count();
    console.log(`Link count for ${pageName}: ${linkCount}`);

    if (linkCount > 0) {
      await linkLocator.first().click();
    } else {
      throw new Error(`No link found for ${pageName} at ${path}`);
    }
    await page.waitForLoadState('networkidle', { timeout: 30000 });
    await page.waitForTimeout(2000);

    // Debug: log all h1, h2 text
    const headings = await page.locator('h1, h2').allTextContents().catch(() => []);
    console.log(`${pageName} headings: ${JSON.stringify(headings)}`);

    const title = await page.textContent('h1').catch(() => 'Not found');
    console.log(`${pageName} title: ${title}`);

    if (checkSelector) {
      const elementVisible = await page.isVisible(checkSelector).catch(() => false);
      console.log(`${pageName} ${checkSelector} visible: ${elementVisible}`);
    }

    // Check if loading spinner is stuck
    const loadingSpinner = await page.isVisible('.spinner, .animate-spin, text="Loading"').catch(() => false);
    console.log(`Loading spinner visible: ${loadingSpinner}`);

    await page.screenshot({ path: `${pageName.toLowerCase().replace(' ', '-')}-screenshot.png`, fullPage: true });
    console.log(`Screenshot saved: ${pageName.toLowerCase().replace(' ', '-')}-screenshot.png`);
  }

  try {
    // Navigate to the dashboard
    console.log('Navigating to http://localhost:5175...');
    await page.goto('http://localhost:5175', { waitUntil: 'networkidle', timeout: 30000 });

    // Wait for the page to load
    await page.waitForTimeout(3000);

    // Check if the dashboard title is visible
    const title = await page.title();
    console.log(`Page title: ${title}`);

    // Check for main dashboard elements
    const sidebarVisible = await page.isVisible('nav, .sidebar, [role="navigation"]');
    console.log(`Sidebar visible: ${sidebarVisible}`);

    // Check for header
    const headerVisible = await page.isVisible('header, .header');
    console.log(`Header visible: ${headerVisible}`);

    // Check for live feed - use text selector
    const liveFeedVisible = await page.getByText('Live Feed').isVisible().catch(() => false);
    console.log(`Live Feed visible: ${liveFeedVisible}`);

    // Check for stats cards
    const statsCards = await page.locator('.stat-card, [class*="stat"], [class*="Stat"]').count();
    console.log(`Stat cards found: ${statsCards}`);

    // Check for charts
    const charts = await page.locator('canvas, svg, [class*="chart"], [class*="Chart"]').count();
    console.log(`Charts found: ${charts}`);

    // Take a screenshot
    await page.screenshot({ path: 'dashboard-screenshot.png', fullPage: true });
    console.log('Screenshot saved: dashboard-screenshot.png');

    // Navigate to Events page
    await navigateAndCheck('/events', 'Events', 'table, [class*="table"], [class*="Table"]');

    // Check for events in table
    const eventRows = await page.locator('tbody tr, [class*="row"]').count();
    console.log(`Event rows found: ${eventRows}`);

    // Navigate to Alerts page
    await navigateAndCheck('/alerts', 'Alerts', 'table, [class*="table"], [class*="Table"]');

    const alertRows = await page.locator('tbody tr, [class*="row"]').count();
    console.log(`Alert rows found: ${alertRows}`);

    // Navigate to Incidents page
    await navigateAndCheck('/incidents', 'Incidents');

    // Navigate to Reports page
    await navigateAndCheck('/reports', 'Reports');

    // Navigate to Settings page
    await navigateAndCheck('/settings', 'Settings');

    // Summary
    console.log('\n=== VERIFICATION SUMMARY ===');
    console.log(`Total console errors: ${errors.length}`);
    if (errors.length > 0) {
      errors.forEach((err, i) => console.log(`  ${i+1}. ${err}`));
    }

    console.log(`\nConsole messages (errors/warnings):`);
    consoleMessages
      .filter(m => m.type === 'error' || m.type === 'warning')
      .forEach((msg, i) => console.log(`  ${i+1}. [${msg.type}] ${msg.text}`));

    const success = errors.length === 0;
    console.log(`\nOverall: ${success ? 'PASS' : 'FAIL'}`);

    await browser.close();
    return success;

  } catch (err) {
    console.error('Error during verification:', err.message);
    errors.push(err.message);
    await browser.close();
    return false;
  }
}

verifyDashboard().then(success => {
  process.exit(success ? 0 : 1);
});