export class BaseEntity {
  public id: string;
  public createdAt: Date;
  public updatedAt: Date;

  constructor(obj?: Partial<BaseEntity>) {
    this.id = obj?.id ?? crypto.randomUUID();
    this.createdAt = obj?.createdAt ?? new Date();
    this.updatedAt = obj?.updatedAt ?? new Date();
    Object.assign(this, obj);
  }
}
