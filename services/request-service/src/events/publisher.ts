import { createPublisher, EventPayload } from '@karmyq/shared';
import { publishDirectedNotification, startDirectedNotificationRelay } from './directedNotifications';
import { publishCompletionEvent, startCompletionDelivery } from './completionEvents';

const shared = createPublisher('request-service');
export async function initEventPublisher() {
  await shared.initEventPublisher();
  startDirectedNotificationRelay();
  startCompletionDelivery();
}
export async function publishEvent<Name extends string>(type: Name, payload: EventPayload<Name>) {
  if (type === 'directed_request_created') return publishDirectedNotification(payload as EventPayload<'directed_request_created'>);
  if (type === 'match_completed') return publishCompletionEvent(payload as EventPayload<'match_completed'>);
  return shared.publishEvent(type, payload);
}
