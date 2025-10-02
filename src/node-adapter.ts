import {
  AdapterType,
  BalanceByAddressResult,
  BaseNodeAdapter,
  GetBlockResult,
  GetHeightResult,
  Transaction,
  FromParams,
  ToParams,
  TxByHashResult,
  TxStatus,
} from './common';
import { XxxTransactionBroadcastParams, XxxTransactionBroadcastResults } from './types';
import axios, { AxiosRequestConfig } from 'axios';

/**
 * Класс, который инициализируется в XxxCoinService для выполнения сетевых запросов.
 *
 * Вместо ХХХ указываем тикер.
 * BaseNodeAdapter - это базовый класс который определяет все методы и их типы.
 * @param network - короткое название сети.
 * @param name - Название провайдера, под которого пишется адаптер (NowNodes, GetBlock, Ankr  и тд).
 * @param confirmationLimit - Количество конфирмаций, число блоков которое отсчитывается после транзакции, чтобы считать ее завершенной.
 * @param utxoConfirmationLimit - Опциональное значение, используется только для сетей с utxo. Количество конфирмаций для utxo, число блоков которое отсчитывается после транзакции, чтобы считать ее завершенной.
 */
export class XtzNodeAdapter extends BaseNodeAdapter {
  constructor(
    readonly network: string,
    readonly name: string = 'NN',
    readonly url: string,
    readonly confirmationLimit: number,
    readonly utxoConfirmationLimit?: number,
    readonly type = AdapterType.Node,
  ) {
    super();
  }

  /**
   * Функция, которая возвращается отформатированные данных по hash'у транзакции и тикеру.
   *
   * Стандартная реализация подразумевает сетевой запрос в сеть по hash'у и получение сырых данных из сети. Которые потом форматируются под ответ.
   * 1. Валидация по методу. В данной реализации поддерживаем только дефолтный метод трансфера. От сети к сети этот метод может отличаться, он может быть как дефолтный и заложен сетью, так и выполняться через специализированный контракт.
   * 2. Валидация по тикеру. Транзакции могут быть как токеновые, так и с нативной монетой. В данное реализации интересуют только транзакции нативной монеты.
   * 3. Валидация по статусу.
   *
   * Рекомендуется сделать дополнительный метод "processTransaction" который будет форматировать сырую транзакцию (не приведенную к общему типу) к формату который требуется на выходе TxByHashResult.
   * Если транзакция является batch-транзакцией (одна транзакция, где средства поступают на несколько адресов), то их необходимо разделить на разные транзакции с одним hash'ом.
   *
   * В случая если сеть не btc-like (нет utxo) и processTransaction вернул массив транзакций, то необходимо взять только первую транзакцию. Так как этот метод, в основном, важен только для получения статуса транзакции.
   */
  async txByHash(
    ticker: string,
    hash: string,
  ): Promise<TxByHashResult> {
    // Try to locate operation within recent blocks
    const head = await this.request<{ level: number }, any>('GET', `${this.url}/chains/main/blocks/head/header`);
    const searchDepth = 20;
    for (let height = head.level; height > head.level - searchDepth && height > 0; height -= 1) {
      const hashes = await this.request<string[][], any>('GET', `${this.url}/chains/main/blocks/${height}/operation_hashes`);
      const flat = hashes.flat();
      if (flat.includes(hash)) {
        const block = await this.request<any, any>('GET', `${this.url}/chains/main/blocks/${height}`);
        const tx = XtzNodeAdapter.extractTransactionFromBlock(hash, ticker, height, block);
        if (tx) return tx;
      }
    }
    return {
      hash,
      ticker,
      from: [],
      to: [],
      status: TxStatus.unknown,
    } as Transaction;
  }

  /**
   * Функция запроса высоты блокчейна.
   */
  async getHeight(): Promise<GetHeightResult> {
    const header = await this.request<{ level: number }, any>('GET', `${this.url}/chains/main/blocks/head/header`);
    return header.level;
  }

  /**
   * Функция запроса блока и транзакций которые в этом блоке находятся по его высоте.
   */
  async getBlock(
    height: number,
  ): Promise<GetBlockResult> {
    const block = await this.request<any, any>('GET', `${this.url}/chains/main/blocks/${height}`);
    const header = block.header;
    const timestamp = new Date(header.timestamp);
    const operations = block.operations as any[];
    const transactions: Transaction[] = [];
    for (const opList of operations) {
      for (const op of opList) {
        for (const content of op.contents ?? []) {
          if (content.kind === 'transaction') {
            const hash: string = op.hash;
            const from: FromParams[] = [{ address: content.source, value: content.amount ?? null }];
            const to: ToParams[] = [{ address: content.destination, value: String(content.amount ?? '0') }];
            transactions.push({ hash, ticker: 'XTZ', from, to, status: TxStatus.unknown, height });
          }
        }
      }
    }
    return {
      height: header.level,
      timestamp,
      transactions,
      data: block,
    };
  }

  /**
   * Функция запроса баланса по адресу и тикеру.
   */
  async balanceByAddress(
    ticker: string,
    address: string,
  ): Promise<BalanceByAddressResult> {
    const balance = await this.request<string, any>('GET', `${this.url}/chains/main/blocks/head/context/contracts/${address}/balance`);
    return { balance, totalBalance: balance };
  }

  /**
   * Функция отправки в сеть подписанной транзакции.
   */
  async txBroadcast(
    ticker: string,
    params: XxxTransactionBroadcastParams,
  ): Promise<XxxTransactionBroadcastResults | { error: string }> {
    const hash = await this.request<string, string>('POST', `${this.url}/injection/operation?chain=main`, params.signedData, {
      'Content-Type': 'application/octet-stream',
    });
    return { hash };
  }

  /**
   * Функция-обертка для выполнения сетевого запроса.
   */
  protected async request<T, U>(method: 'POST' | 'GET' | 'PUT' | 'DELETE', url: string, data?: U, headers?: Record<string, string | number>): Promise<T> {
    const config: AxiosRequestConfig = {
      method,
      url,
      headers: headers as Record<string, string> | undefined,
      timeout: 30_000,
      data,
    };

    const response = await axios.request<T>(config);
    return response.data;
  }

  private static extractTransactionFromBlock(hash: string, ticker: string, height: number, block: any): Transaction | null {
    for (const opList of block.operations ?? []) {
      for (const op of opList) {
        if (op.hash !== hash) continue;
        for (const content of op.contents ?? []) {
          if (content.kind === 'transaction') {
            const from: FromParams[] = [{ address: content.source, value: content.amount ?? null }];
            const to: ToParams[] = [{ address: content.destination, value: String(content.amount ?? '0') }];
            return { hash, ticker, from, to, status: TxStatus.unknown, height } as Transaction;
          }
        }
      }
    }
    return null;
  }
}
