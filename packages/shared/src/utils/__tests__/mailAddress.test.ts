import { isSimulatedAddress, neverWriteTo } from '../../../utils/mailAddress';

it.each(['maria.reyes@test.karmyq.com', 'SIM@TEST.KARMYQ.COM', 'a@test.karmyq.com '])('%s belongs to a demo account', (address) => {
  expect([isSimulatedAddress(address), neverWriteTo(address)]).toEqual([true, true]);
});

it.each(['a@deleted.invalid', 'a@x.test', 'a@b.example', 'a@example.com', 'a@mail.example.org', 'a@localhost', 'A@EXAMPLE.NET'])('%s can receive nothing', (address) => {
  expect([isSimulatedAddress(address), neverWriteTo(address)]).toEqual([false, true]);
});

it.each(['a@karmyq.com', 'a@notexample.com', 'a@example.community', 'test@karmyq.com', 'a@mytest.karmyq.com.au', 'a@contest.org'])('%s is a real address', (address) => {
  expect(neverWriteTo(address)).toBe(false);
});
