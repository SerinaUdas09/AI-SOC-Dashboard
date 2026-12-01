const { chromium } = require('playwright');

async function verifyDashboard() {
  const browser = await chromium.launch({ headless: true });
  const page = await browser.newPage();

  const errors = [];
  const consoleMessages = [];

  page.on('console', msg => {
    consoleMessages.push({ type: msg.type(), text: msg.text() });
    if (msg.type() === 'error') {
      errors.push(msg.text());
    }
  });

  page.on('pageerror', err => {
    errors.push(err.message);
  });

  try {
    // Navigate to the dashboard
    console.log('Navigating to http://localhost:5173...');
    await page.goto('http://localhost:5173', { waitUntil: 'networkidle', timeout: 30000 });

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

    // Check for live feed
    const liveFeedVisible = await page.isVisible('.live-feed, [class*="LiveFeed"], text="Live Feed"');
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
    console.log('\n--- Navigating to Events page ---');
    await page.click('a[href="/events"], button:has-text("Events"), [data-testid="events-link"]');
    await page.waitForTimeout(2000);

    const eventsTitle = await page.textContent('h1, h2, .page-title');
    console.log(`Events page title: ${eventsTitle}`);

    // Check for events table
    const eventsTable = await page.isVisible('table, [class*="table"], [class*="Table"]');
    console.log(`Events table visible: ${eventsTable}`);

    // Take screenshot of events page
    await page.screenshot({ path: 'events-screenshot.png', fullPage: true });
    console.log('Screenshot saved: events-screenshot.png');

    // Navigate to Alerts page
    console.log('\n--- Navigating to Alerts page ---');
    await page.click('a[href="/alerts"], button:has-text("Alerts"), [data-testid="alerts-link"]');
    await page.waitForTimeout(2000);

    const alertsTitle = await page.textContent('h1, h2, .page-title');
    console.log(`Alerts page title: ${alertsTitle}`);

    const alertsTable = await page.isVisible('table, [class*="table"], [class*="Table"]');
    console.log(`Alerts table visible: ${alertsTable}`);

    await page.screenshot({ path: 'alerts-screenshot.png', fullPage: true });
    console.log('Screenshot saved: alerts-screenshot.png');

    // Navigate to Incidents page
    console.log('\n--- Navigating to Incidents page ---');
    await page.click('a[href="/incidents"], button:has-text("Incidents"), [data-testid="incidents-link"]');
    await page.waitForTimeout(2000);

    const incidentsTitle = await page.textContent('h1, h2, .page-title');
    console.log(`Incidents page title: ${incidentsTitle}`);

    await page.screenshot({ path: 'incidents-screenshot.png', fullPage: true });
    console.log('Screenshot saved: incidents-screenshot.png');

    // Navigate to Reports page
    console.log('\n--- Navigating to Reports page ---');
    await page.click('a[href="/reports"], button:has-text("Reports"), [data-testid="reports-link"]');
    await page.waitForTimeout(2000);

    const reportsTitle = await page.textContent('h1, h2, .page-title');
    console.log(`Reports page title: ${reportsTitle}`);

    await page.screenshot({ path: 'reports-screenshot.png', fullPage: true });
    console.log('Screenshot saved: reports-screenshot.png');

    // Navigate to Settings page
    console.log('\n--- Navigating to Settings page ---');
    await page.click('a[href="/settings"], button:has-text("Settings"), [data-testid="settings-link"]');
    await page.waitForTimeout(2000);

    const settingsTitle = await page.textContent('h1, h2, .page-title');
    console.log(`Settings page title: ${settingsTitle}`);

    await page.screenshot({ path: 'settings-screenshot.png', fullPage: true });
    console.log('Screenshot saved: settings-screenshot.png');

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