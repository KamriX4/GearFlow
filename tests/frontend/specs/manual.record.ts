import { test } from '../booking'
import { demo } from '../orders'
import { demoLoginControls } from '../simulationControls'

test.use({ controls: true, autoOpenBooking: false })

test('Demonstracja konta klienta i doradcy', async ({ page, calendar }) => {
  calendar.seedDemo()
  calendar.onMail = (code, address) => console.log('Testowa skrzynka GearFlow', address ?? 'rejestracja', code)
  await page.addInitScript(demoLoginControls, demo)
  await page.goto('/logowanie')
  await page.getByRole('group', { name: 'Konto testowe' }).waitFor()
  await page.pause()
})

test('Nagrywanie formularza z symulowanym API', async ({ page, calendar }) => {
  calendar.enableAdvisor()
  calendar.onMail = (code, address) => console.log('Testowa skrzynka GearFlow', address ?? 'rejestracja', code)
  await page.goto('/rezerwacja', { waitUntil: 'commit' })
  await page.pause()
})
