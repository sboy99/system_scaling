export interface PackageMetadata {
  readonly name: string;
  readonly description: string;
  readonly version: string;
}

export class ProjectInfo {
  constructor(
    private readonly metadata: PackageMetadata,
    private readonly commit: string,
  ) {}

  toJSON() {
    return {
      name: this.metadata.name,
      description: this.metadata.description,
      version: this.metadata.version,
      commit: this.commit,
    };
  }
}
