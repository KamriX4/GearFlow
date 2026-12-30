import { expect, test } from '../booking'

test.use({ controls: true })

test('Nagrywanie formularza z symulowanym API', async ({ page, calendar }) => {
  calendar.onMail = code => console.log('Testowa skrzynka GearFlow — kod rejestracji ' + code)
  await expect(page.getByRole('button', { name: 'Inne / Nietypowa usterka' })).toBeVisible()
  await page.pause()
})
