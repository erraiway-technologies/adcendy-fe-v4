/**
 * V3-672: which route questions the listed sales channels raise - whether the
 * website takes orders (the own website is listed), whether buyers finish
 * ordering in chat (a chat or social channel is listed), and which channels
 * the plan covers (more than one is listed). A channel's kind comes from the
 * market list; an earlier draft's generic "website" is its own kind.
 */
export function routeQuestionAsks(
  channels: Array<{ channel?: string }> | undefined,
  options: Array<{ value: string; category?: string }>,
) {
  const listed = [...new Set((channels ?? []).map((row) => row.channel ?? '').filter(Boolean))];
  const kindOf = (channel: string) =>
    options.find((option) => option.value === channel)?.category ?? (channel === 'website' ? 'website' : channel);
  const kinds = new Set(listed.map(kindOf));
  return {
    websiteTakesOrders: kinds.has('website'),
    chatClose: kinds.has('messaging') || kinds.has('social'),
    planChannels: listed.length > 1,
    listed,
  };
}

/** The route answers to save: each only where its question is asked. */
export function routeQuestionsFor(
  channels: Array<{ channel?: string }> | undefined,
  options: Array<{ value: string; category?: string }>,
  answers: { websiteTakesOrders?: string; chatClose?: string; planChannels?: string[] },
) {
  const asks = routeQuestionAsks(channels, options);
  return {
    websiteTakesOrders: asks.websiteTakesOrders ? answers.websiteTakesOrders || undefined : undefined,
    chatClose: asks.chatClose ? answers.chatClose || undefined : undefined,
    planChannels: asks.planChannels
      ? (answers.planChannels ?? []).filter((channel) => asks.listed.includes(channel))
      : undefined,
  };
}
