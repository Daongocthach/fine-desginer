export const selectionStore = {
  selectedId: null,
  select(id) {
    this.selectedId = id
  },
  clear() {
    this.selectedId = null
  },
}
