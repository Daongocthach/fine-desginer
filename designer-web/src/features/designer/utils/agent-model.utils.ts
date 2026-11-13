/** False only when the gateway's model list is known and does not contain the saved model. */
export function isModelAvailable(model: string, models: ReadonlyArray<{ id: string }> | undefined): boolean {
  return !model || !models?.length || models.some((item) => item.id === model)
}
