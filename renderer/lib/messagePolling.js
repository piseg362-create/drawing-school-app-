export const ACTIVE_POLL_MS = 3000;
export const IDLE_POLL_MS = 30000;

/**
 * Determines whether to refresh message logs and how long to wait before the
 * next queue status check. Idle queues avoid polling GET /api/messages.
 */
export function getMessagePollingPlan({
  isProcessing = false,
  pendingCount = 0,
  wasActive = false,
  isHidden = false,
} = {}) {
  const isActive = Boolean(isProcessing) || Number(pendingCount) > 0;

  if (isHidden) {
    return {
      isActive,
      shouldFetchMessages: false,
      nextDelayMs: null,
    };
  }

  return {
    isActive,
    // Refresh logs while processing or once right after finishing so final statuses appear
    shouldFetchMessages: isActive || wasActive,
    nextDelayMs: isActive ? ACTIVE_POLL_MS : IDLE_POLL_MS,
  };
}
