/**
 * DTO 校验装饰器出口：@scccccccc/elpis/validation
 *
 * 指向框架 node_modules 里的 class-validator，与内核 ValidationPipe 共用
 * 同一个 MetadataStorage。业务仓如果自己再装一份 class-validator，
 * DTO 装饰器注册到 A 实例、ValidationPipe 从 B 实例读，校验会静默失效。
 *
 * IsNumberOrString 是 1.0 router-schema 里 price / inventory
 * ['number', 'string'] 联合类型的可复用约束（registerDecorator 同样注册到同一实例）。
 */
const classValidator = require('class-validator');
const {
  IsNumberOrString,
} = require('../dist/common/validation/is-number-or-string.decorator');

module.exports = {
  ...classValidator,
  IsNumberOrString,
};
