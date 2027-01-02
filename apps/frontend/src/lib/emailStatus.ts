import { accountService } from './api'
import { getAuthSessionGeneration } from './session'

let asked: { generation: string | null; answer: Promise<boolean> } | undefined

/** Does this member have an address to confirm, and could Karmyq send the link? Asked once for each sign-in. */
export function hasAddressToConfirm(): Promise<boolean> {
  const generation = getAuthSessionGeneration()
  if (asked?.generation !== generation) {
    const answer = (async () => {
      const { data: { confirm_email } } = await accountService.capabilities()
      return confirm_email && !(await accountService.getEmail()).data.confirmed
    })()
    asked = { generation, answer }
    answer.catch(() => { asked = undefined })
  }
  return asked!.answer
}

/** The address was confirmed or corrected: ask again. */
export const forgetEmailStatus = (): void => { asked = undefined }
