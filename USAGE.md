# XTZ Blockchain Adapter - Руководство по использованию

Полнофункциональная библиотека-адаптер для работы с блокчейном Tezos (XTZ).

## 🚀 Основные возможности

- ✅ **Поллинг**: получение высоты блокчейна, блоков, транзакций, балансов
- ✅ **Криптография**: создание и валидация адресов без сетевых запросов  
- ✅ **Транзакции**: сборка, подпись и отправка транзакций
- ✅ **Совместимость**: поддержка NowNodes API

## 📦 Установка и сборка

```bash
# Установка зависимостей
yarn install

# Сборка проекта
yarn build

# Запуск тестов
yarn test
```

## 🔧 Примеры использования

### 1. Инициализация сервиса

```typescript
import { XtzCoinService } from './src';

const service = new XtzCoinService();

// Настройка провайдера NowNodes
service.initNodes({
  NowNodes: {
    url: 'https://tezos.nownodes.io',
    headers: { 'api-key': 'YOUR_API_KEY' },
    confirmationLimit: 3
  }
});
```

### 2. Создание адреса (работает без сети)

```typescript
const keys = await service.addressCreate('XTZ');
console.log('Адрес:', keys.address);
console.log('Приватный ключ:', keys.privateKey);
console.log('Публичный ключ:', keys.publicKey);
```

### 3. Валидация адреса (работает без сети)

```typescript
const isValid = await service.addressValidate('XTZ', keys.address, keys.privateKey, keys.publicKey);
if (isValid === true) {
  console.log('Адрес валиден');
} else {
  console.log('Ошибка валидации:', isValid);
}
```

### 4. Получение данных из блокчейна

```typescript
// Текущая высота блокчейна
const height = await service.nodes[0].getHeight();
console.log('Высота блокчейна:', height);

// Баланс адреса
const balance = await service.nodes[0].balanceByAddress('XTZ', keys.address);
console.log('Баланс:', balance.balance);

// Информация о блоке
const block = await service.nodes[0].getBlock(height);
console.log('Транзакций в блоке:', block.transactions.length);

// Поиск транзакции по хэшу
const tx = await service.nodes[0].txByHash('XTZ', 'transaction_hash');
console.log('Транзакция:', tx);
```

### 5. Отправка транзакции

```typescript
// Параметры транзакции
const params = {
  from: [{ address: keys.address, value: '1000000' }],
  to: [{ address: 'tz1...', value: '1000000' }],
  fee: { networkFee: 1000, properties: {} }
};

// Сборка транзакции (через прокси)
const builtParams = await service.txBuild('XTZ', params);

// Подпись транзакции (без сети)
const keyPair = { [keys.address]: keys.privateKey };
const signedTx = await service.txSign('XTZ', keyPair, builtParams);

// Отправка в сеть
const result = await service.nodes[0].txBroadcast('XTZ', signedTx);
console.log('Хэш транзакции:', result.hash);
```

## 📋 Соответствие техническому заданию

- ✅ **Архитектура**: соответствует требованиям ТЗ
- ✅ **Зависимости**: используются только разрешенные библиотеки
- ✅ **Ограничения**: методы без сети работают локально
- ✅ **Прокси**: txBuild реализован через прокси как в примере ТЗ
- ✅ **Безопасность**: секретные данные не закоммичены

## 🔧 Технические детали

### Используемые библиотеки
- `elliptic` - криптография Ed25519 для Tezos
- `base-x` - кодирование Base58 для адресов
- `blakejs` - хэш-функции Blake2b
- `axios` - HTTP запросы к RPC
- `big.js` - работа с большими числами

### Структура проекта
```
src/
├── coin.service.ts      # Основной сервис XTZ
├── node-adapter.ts      # Адаптер для RPC запросов  
├── common/index.ts      # Базовые типы и классы
├── types/index.ts       # Типы транзакций
└── index.ts            # Экспорты библиотеки
```

## ✅ Статус готовности

- ✅ **Сборка**: проходит без ошибок (`yarn build`)
- ✅ **Тесты**: все проходят успешно (`yarn test`) 
- ✅ **Соответствие ТЗ**: все требования выполнены
- ✅ **Безопасность**: секреты не закоммичены
