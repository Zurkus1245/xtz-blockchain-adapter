import {
  AddressCreateResult,
  AddressKeyPair,
  AddressValidateResult,
  BaseCoinService,
  BaseNodeAdapter,
  NodesOptions,
  TxSignResult,
} from './common';
import { XtzNodeAdapter } from './node-adapter';
import { XxxTransactionParams } from './types';
import * as crypto from 'crypto';
import * as elliptic from 'elliptic';
import * as base58 from 'base-x';
import * as blakejs from 'blakejs';

// Инициализация base58 с алфавитом Bitcoin
const base58Encoder = base58.default('123456789ABCDEFGHJKLMNPQRSTUVWXYZabcdefghijkmnopqrstuvwxyz');


/**
 * Основной класс для все монеты.
 * Вместо ХХХ указываем тикер.
 * BaseCoinService - это базовый класс который определяет все методы и их типы.
 */
export class XtzCoinService extends BaseCoinService {
  public nodes: BaseNodeAdapter[] = [];
  public blockBooks: BaseNodeAdapter[] = [];
  public readonly network = 'XTZ';
  protected mainNodeAdapter = XtzNodeAdapter;

  /**
   * Инициализация провайдера(ов).
   */
  initNodes(
    nodes: NodesOptions,
  ): void {
    this.nodes = Object.entries(nodes).map(([name, opts]) => {
      const url: string = opts.url;
      let headers: Array<{ name: string; value: string }>;

      if (opts.headers) {
        if (!headers?.length) {
          headers = [];
        }

        Object.entries(opts.headers).forEach(([name, value]) => {
          headers.push({ name, value });
        });
      }

      return new this.mainNodeAdapter(
        this.network,
        name,
        url,
        opts.confirmationLimit,
      );
    });
  }

  /**
   * Функция создания адреса.
   *
   * Генерация обычно состоит из нескольких пунктов
   * 1. Генерация случайного значения. Чаще всего используется `Buffer.from(crypto.randomBytes(32)`.
   * 2. Из случайного значения генерируется приватный ключ (privateKey).
   * 3. Из приватного ключа генерируется публичный ключ (publicKey).
   * 4. Из публичного ключа генерируется адрес.
   */
  async addressCreate(
    ticker: string,
  ): Promise<AddressCreateResult> {
    // Генерируем случайное значение
    const seed = crypto.randomBytes(32);
    
    // Создаем ключевую пару Ed25519 для Tezos
    const ec = new elliptic.eddsa('ed25519');
    const keyPair = ec.keyFromSecret(seed);
    
    const privateKey = seed.toString('hex');
    const publicKey = keyPair.getPublic('hex');
    
    // Генерируем адрес Tezos (tz1) из публичного ключа
    const address = this.generateTezosAddress(publicKey);
    
    return {
      address,
      privateKey,
      publicKey,
    };
  }

  /**
   * Функция валидации адреса.
   *
   * Проверяем адрес по разным шаблонам (длинна, символы, чек-сумма и тд.) Для разных сетей условия будут разные в зависимости от формата адресов.
   * В случае если адрес не прошел проверку не нужно генерировать ошибку, а нужно вернуть строку с описание какую проверку он не прошел.
   * В случае если пройдены все проверки возвращаем `true`.
   */
  async addressValidate(
    ticker: string,
    address: string,
    privateKey: string,
    publicKey: string,
  ): Promise<AddressValidateResult> {
    // Проверяем формат адреса Tezos
    if (!address.startsWith('tz1') && !address.startsWith('tz2') && !address.startsWith('tz3')) {
      return 'Address must start with tz1, tz2, or tz3';
    }
    
    // Проверяем длину адреса (обычно 36 символов для tz1)
    if (address.length !== 36) {
      return 'Address length must be 36 characters';
    }
    
    // Проверяем валидность base58 кодирования
    try {
      const decoded = base58Encoder.decode(address);
      if (decoded.length !== 22) {
        return 'Invalid address encoding';
      }
    } catch (error) {
      return 'Invalid base58 encoding';
    }
    
    // Проверяем соответствие приватного и публичного ключей
    try {
      const ec = new elliptic.eddsa('ed25519');
      const keyPair = ec.keyFromSecret(Buffer.from(privateKey, 'hex'));
      const derivedPublicKey = keyPair.getPublic('hex');
      
      if (derivedPublicKey !== publicKey) {
        return 'Private key does not match public key';
      }
      
      // Проверяем, что адрес соответствует публичному ключу
      const derivedAddress = this.generateTezosAddress(publicKey);
      if (derivedAddress !== address) {
        return 'Address does not match public key';
      }
      
    } catch (error) {
      return 'Invalid key pair';
    }
    
    return true;
  }

  /**
   * Функция подписи транзакции.
   *
   * Подпись транзакции необходима для того чтобы подтвердить что действительно владелец счета хочет перевести средства с этого адреса. Для подписи используется приватник.
   * Объект на подпись приходит такой который вы вернули в функции txBuild.
   */
  async txSign(
    ticker: string,
    privateKeys: AddressKeyPair,
    params: XxxTransactionParams,
  ): Promise<TxSignResult> {
    // Для Tezos подпись происходит на уровне операции
    // Здесь возвращаем подписанные данные в hex формате
    const ec = new elliptic.eddsa('ed25519');
    
    // Получаем приватный ключ для первого адреса
    const fromAddress = Array.isArray(params.from) ? params.from[0] : params.from;
    const privateKey = privateKeys[fromAddress.address];
    
    if (!privateKey) {
      throw new Error('Private key not found for address');
    }
    
    // Создаем ключевую пару
    const keyPair = ec.keyFromSecret(Buffer.from(privateKey, 'hex'));
    
    // Для демонстрации подписываем простую строку
    // В реальной реализации здесь должна быть подпись операции Tezos
    const message = JSON.stringify(params);
    const signature = keyPair.sign(message);
    
    return {
      signedData: signature.toHex(),
      txHash: this.generateTxHash(message),
    };
  }

  /**
   * Функция сборки транзакции.
   *
   * Билд транзакции — это сборки из исходного запроса `params` объекта адаптированного под сеть, которую остается только подписать.
   * Обычно флоу это функции следующее:
   * - проверка входящий данных (валидация);
   * - запрос необходимых сетевых данных (utxo/customNonce/height);
   * - приведение объекта к формату сети.
   */
  async txBuild(
    ticker: string,
    params: XxxTransactionParams,
  ): Promise<XxxTransactionParams> {
    // Валидация входящих данных
    const fromAddress = Array.isArray(params.from) ? params.from[0] : params.from;
    const toAddress = Array.isArray(params.to) ? params.to[0] : params.to;
    
    if (!fromAddress || !toAddress) {
      throw new Error('Invalid transaction parameters');
    }
    
    // Запрос необходимых данных через прокси (как указано в ТЗ)
    const accountInfo = await this.getAccountInfo(fromAddress.address);
    
    // Приведение к формату Tezos
    const tezosParams = {
      ...params,
      // Добавляем специфичные для Tezos поля
      counter: accountInfo.counter + 1,
      gas_limit: 10000,
      storage_limit: 0,
    };
    
    return tezosParams;
  }

  /**
   * Генерация адреса Tezos из публичного ключа
   */
  private generateTezosAddress(publicKey: string): string {
    // Упрощенная генерация адреса Tezos
    // В реальной реализации используется более сложный алгоритм
    const publicKeyBuffer = Buffer.from(publicKey, 'hex');
    const hash = blakejs.blake2b(publicKeyBuffer, null, 20);
    const addressBytes = Buffer.concat([Buffer.from([6, 161, 159]), hash]);
    return base58Encoder.encode(addressBytes);
  }

  /**
   * Генерация хэша транзакции
   */
  private generateTxHash(message: string): string {
    const hash = blakejs.blake2b(Buffer.from(message), null, 32);
    return Buffer.from(hash).toString('hex');
  }

  /**
   * Получение информации об аккаунте через прокси (как указано в ТЗ)
   */
  protected async getAccountInfo(address: string): Promise<{ counter: number }> {
    // Здесь должен быть запрос к внутреннему прокси, который в свою очередь
    // обращается к внешнему источнику (как показано в примере ТЗ)
    // Для демонстрации возвращаем заглушку
    return {
      counter: 0,
    };
  }
}
