-- Migration number: 0001 	 2026-11-24T09:49:30.697Z

-- 表
-- 用户权限表
CREATE TABLE IF NOT EXISTS role (
    id INTEGER PRIMARY KEY,
    name TEXT NOT NULL UNIQUE
);
INSERT OR IGNORE INTO role (id,name) 
    VALUES
        (1,'Admin'),
        (2,'Merchant'),
        (3,'User');
-- 用户表
CREATE TABLE IF NOT EXISTS users (
    -- 用户基本注册信息
    id INTEGER PRIMARY KEY AUTOINCREMENT,
    name TEXT NOT NULL UNIQUE,
    email TEXT UNIQUE,
    passwd_hash TEXT NOT NULL,
    role_id INT NOT NULL,
    email_verify INT NOT NULL,
    banned INT NOT NULL CHECK(banned IN (1,0)) DEFAULT 0,
    created_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP,
    FOREIGN KEY (role_id)
        REFERENCES role(id)
        ON DELETE CASCADE
);

CREATE TABLE IF NOT EXISTS email_verify (
    id INTEGER PRIMARY KEY AUTOINCREMENT,
    user_id INTEGER NOT NULL,
    email TEXT NOT NULL,
    code_hash TEXT NOT NULL,
    created_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP,
    FOREIGN KEY (user_id)
        REFERENCES users(id)
        ON DELETE CASCADE
);

-- 连锁品牌表
CREATE TABLE IF NOT EXISTS company (
    id INTEGER PRIMARY KEY AUTOINCREMENT,
    name TEXT NOT NULL UNIQUE
);

-- 商家信息
CREATE TABLE IF NOT EXISTS merchant (
    id INTEGER PRIMARY KEY AUTOINCREMENT,
    name TEXT NOT NULL,
    company_id INTEGER,-- 关联的连锁品牌id
    address TEXT NOT NULL,
    prov TEXT NOT NULL,-- 省份
    city TEXT NOT NULL,-- 城市
    district TEXT,-- 区域（比如海淀、黄埔、屯门、新宿等）
    lng REAL NOT NULL CHECK(lng BETWEEN -180 AND 180),
    lat REAL NOT NULL CHECK(lat BETWEEN -90 AND 90),
    added_user_id INTEGER, --关联users id
    verify INTEGER,
    selfService INT DEFAULT 0-- 是否支持自助pos机，默认没有
        CHECK(selfService IN (1,0)),
    created_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP,

    FOREIGN KEY (company_id)-- 对company id 的外键约束
        REFERENCES company(id)
        ON DELETE SET NULL,-- 品牌被删除的时候将商家的值设置为NULL（运营的时候应该没有傻逼区删品牌吧）
    
    FOREIGN KEY (added_user_id)--对 users id 的外键约束
        REFERENCES users(id)
        ON DELETE SET NULL,
    
    FOREIGN KEY (verify)-- 对users id的外键约束
        REFERENCES users(id)
        ON DELETE SET NULL,
    
    UNIQUE(lat,lng,address,company_id)
);

-- 卡组织信息，用于保存支持的卡组织的商家
CREATE TABLE IF NOT EXISTS cardScheme (
    id INTEGER PRIMARY KEY AUTOINCREMENT,
    name TEXT NOT NULL CHECK(name IN(
        'CUP','MC','VISA','JCB','AMEX','DISCOVER','DINERS','RUPAY','ELO','MIR'
    )),
    merchant_id INTEGER NOT NULL,
    FOREIGN KEY (merchant_id)
        REFERENCES merchant(id)
        ON DELETE CASCADE,
    
    UNIQUE (merchant_id, name)
);

-- 支持的钱包形式，是支持apple wallet还是google wallet？
CREATE TABLE IF NOT EXISTS digitalWallet(
    id INTEGER PRIMARY KEY AUTOINCREMENT,
    name TEXT CHECK(name IN('AppleWallet','googleWallet')),
    merchant_id INTEGER NOT NULL,
    FOREIGN KEY (merchant_id)
        REFERENCES merchant(id)
        ON DELETE CASCADE,
    
    UNIQUE(merchant_id, name)
);

--支持的刷卡方式
CREATE TABLE IF NOT EXISTS entryMode(
    id INTEGER PRIMARY KEY AUTOINCREMENT,
    mode TEXT CHECK(mode IN('TAP','SWIPE','INSERT','MANUAL')),
    merchant_id INTEGER NOT NULL,
    FOREIGN KEY (merchant_id)
        REFERENCES merchant(id)
        ON DELETE CASCADE,
    
    UNIQUE (merchant_id, mode)
);


-- 索引
-- 用索引查询时使用SELECT * FROM merchant WHERE company_id = 5;就可以，没有什么特殊的语法
-- 用户权限索引
CREATE INDEX IF NOT EXISTS idx_user_role_id
    ON users(role_id);
-- 商家和品牌之间的索引
CREATE INDEX IF NOT EXISTS idx_merchant_company_id
    ON merchant(company_id);
-- 商家和用户之间，用于注明谁添加的这个商户
CREATE INDEX IF NOT EXISTS idx_merchant_users_id
    ON merchant(added_user_id);
-- 商家和用户商家之间
CREATE INDEX IF NOT EXISTS idx_merchant_verify_users_id
    ON merchant(verify);
-- 卡组织
CREATE INDEX IF NOT EXISTS idx_cardScheme_merchant_id
    ON cardScheme(merchant_id);
-- 支持的电子钱包
CREATE INDEX IF NOT EXISTS idx_digitalWallet_merchant_id
    ON digitalWallet(merchant_id);
--支持的刷卡方式
CREATE INDEX IF NOT EXISTS idx_entryMode_merchant_id
    ON entryMode(merchant_id);