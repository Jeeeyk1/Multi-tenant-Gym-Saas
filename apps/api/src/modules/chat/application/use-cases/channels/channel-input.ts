import { ValidationError } from '../../../../../common/errors';
import {
  CHANNEL_DESCRIPTION_MAX,
  CHANNEL_NAME_MAX,
  CHANNEL_NAME_MIN,
  isValidChannelName,
  normaliseChannelDescription,
  normaliseChannelName,
} from '../../../domain/channel-rules';

/** The cleaned name, or a 422 when it's too short or long once trimmed. */
export function channelName(raw: string): string {
  const name = normaliseChannelName(raw);
  if (!isValidChannelName(name)) {
    throw new ValidationError(`Channel name must be ${CHANNEL_NAME_MIN} to ${CHANNEL_NAME_MAX} characters`, 'CHANNEL_NAME_INVALID');
  }
  return name;
}

export function channelDescription(raw: string | null | undefined): string | null {
  const description = normaliseChannelDescription(raw);
  if (description && description.length > CHANNEL_DESCRIPTION_MAX) {
    throw new ValidationError(`Description can be up to ${CHANNEL_DESCRIPTION_MAX} characters`, 'CHANNEL_DESCRIPTION_INVALID');
  }
  return description;
}
