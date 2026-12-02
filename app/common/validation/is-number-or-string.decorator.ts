import {
  registerDecorator,
  type ValidationArguments,
  type ValidationOptions,
  ValidatorConstraint,
  type ValidatorConstraintInterface,
} from 'class-validator';

/**
 * 1.0 router-schema 里 price / inventory 的类型是 ['number', 'string']：
 * 前端 input-number 提交数字，普通 input 提交字符串，两种都收。
 * class-validator 没有内置的联合类型校验，这里补一个可复用的约束。
 *
 * 用法：@IsNumberOrString()
 */
@ValidatorConstraint({ name: 'isNumberOrString', async: false })
export class IsNumberOrStringConstraint implements ValidatorConstraintInterface {
  validate(value: unknown): boolean {
    return typeof value === 'number' || typeof value === 'string';
  }

  defaultMessage(args: ValidationArguments): string {
    return `${args.property} must be a number or a string`;
  }
}

export function IsNumberOrString(
  validationOptions?: ValidationOptions,
): (object: object, propertyName: string) => void {
  return (object: object, propertyName: string): void => {
    registerDecorator({
      target: object.constructor,
      propertyName,
      options: validationOptions,
      validator: IsNumberOrStringConstraint,
    });
  };
}
