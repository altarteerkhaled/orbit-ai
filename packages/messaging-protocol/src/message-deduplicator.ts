export class MessageDeduplicator {
  private readonly seen = new Set<string>();

  constructor(private readonly capacity = 1_000) {}

  isDuplicate(id: string): boolean {
    if (this.seen.has(id)) {
      return true;
    }
    this.seen.add(id);
    if (this.seen.size > this.capacity) {
      const [oldest] = this.seen;
      this.seen.delete(oldest!);
    }
    return false;
  }
}
