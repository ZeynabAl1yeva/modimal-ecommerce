# Modimal — tələbələr üçün API təlimatı

Bu sənəd mövcud backend ilə JavaScript və React frontend hazırlamaq üçündür. Backend kodunu dəyişmək tələb olunmur. Yoxlama tarixi: **7 dekabr 2026**. Nümunə ID-lər, istifadəçilər və qiymətlər izah üçündür; real verilənlər bazanızda fərqli ola bilər. Real ID və slug-ları siyahı Response-larından götürün. Qısaldılmış Response-larda yalnız izah olunan mövcud sahələr göstərilir; tam cavab əlavə sahələr də daşıya bilər. JSON nümunələrindəki mətnlər backend-in qaytardığı dildə saxlanılıb.

### Mündəricat

1. [Modimal Backend haqqında](#haqqinda)
2. [Backend-in işə salınması](#ishey-salma)
3. [API Base URL](#base-url)
4. [Axios konfiqurasiyası](#axios)
5. [Bütün API endpoint-lərinin siyahısı](#endpointler)
6. [Products API](#products)
7. [Product Details API](#product-details)
8. [Categories API](#categories)
9. [Collections API](#collections)
10. [Modiweek API](#modiweek)
11. [Bundles API](#bundles)
12. [Product Filtering](#filtering)
13. [Dynamic Filter Options API](#facets)
14. [Product Sorting](#sorting)
15. [Pagination](#pagination)
16. [Product Discount System](#discounts)
17. [Product Images](#images)
    - [Video fayllarının backend-dən əldə edilməsi](#videos)
18. [Authentication API](#authentication)
19. [Protected API sorğuları](#protected)
20. [Payment API](#payment)
21. [HTTP Status Codes və Error Handling](#errors)
22. [Swagger API Documentation](#swagger)
23. [Praktiki React nümunələri](#react)
24. [Tez-tez edilən səhvlər](#mistakes)
25. [API Cheat Sheet](#cheat-sheet)

<a id="haqqinda"></a>

## 1. Modimal Backend haqqında

Frontend görünüşü göstərir, backend isə məhsul, kateqoriya, kolleksiya, bundle və istifadəçi məlumatını verir. **Endpoint** müəyyən əməliyyatın ünvanıdır. **Request** göndərdiyiniz sorğu, **Response** isə serverin cavabıdır. `GET` məlumat oxuyur; müştəri API-sində `POST` qeydiyyat, giriş və demo checkout üçün istifadə olunur.

Bu backend-də public oxuma, Bearer JWT Authentication, serverdə hesablanan endirimlər, dinamik filtrlər və ayrıca satın alına bilən bundle-lar mövcuddur. Məhsul yaratmaq və redaktə etmək tələbə storefront API-sinin işi deyil; admin endpoint-ləri bu əsas arayışa daxil edilmir.

**Mövcud olmayan imkanlar:** ayrıca müştəri logout, refresh-token, parol bərpası, server səbəti, sifariş siyahısı və real ödəniş provayderi endpoint-i yoxdur. Səbəti frontend state-də idarə edin. Checkout isə simulyasiyadır; onun yeni rejimi real bazadakı stoku dəyişə bildiyindən sınaq bazasından istifadə edin.

<a id="ishey-salma"></a>

## 2. Backend-in işə salınması

### 2.1. Asılılıqlar və uyğun Node.js

Terminalı backend layihəsinin kökündə açın. `package.json` bu Node.js aralıqlarını dəstəkləyir: `^22.22.2`, `^24.15.0` və ya `>=26.0.0`. Uyğun versiyanı seçib işlədin:

```powershell
node --version
npm ci
```

Yalnız backend-i işə salmaq üçün `admin/` asılılıqlarını quraşdırmaq lazım deyil. Öz React layihəniz ayrıca qovluqda ola bilər. Bu checkout-da sistem Node köhnədirsə, mövcud lokal runtime-ı cari PowerShell sessiyası üçün seçmək olar:

```powershell
$env:Path = "$PWD\.cache\runtime\node-v26.13.1-win-x64;$env:Path"
node --version
```

### 2.2. `.env` hazırlanması

Mövcud `.env` faylını əvəz etməyin. Fayl yoxdursa nümunəni köçürün:

```powershell
if (-not (Test-Path .env)) { Copy-Item .env.example .env }
```

```env
PORT=5000
MONGO_URI=mongodb+srv://YOUR_DB_USER:YOUR_URL_ENCODED_PASSWORD@YOUR_CLUSTER.mongodb.net/modimal
JWT_SECRET=YOUR_RANDOM_SECRET_AT_LEAST_32_CHARACTERS
JWT_EXPIRES_IN=7d
CLIENT_URL=http://localhost:5173
ADMIN_ORIGIN=http://localhost:5173,http://localhost:5000
```

Bunlar təhlükəsiz əvəzedici mətnlərdir; onları öz lokal konfiqurasiyanızla əvəz edin. `JWT_SECRET` üçün təsadüfi dəyər yaradın, mətn nümunəsini istifadə etməyin:

```powershell
node -e "console.log(require('node:crypto').randomBytes(48).toString('hex'))"
```

| Dəyişən          | Tələb və məqsəd                                                                                               |
| ---------------- | ------------------------------------------------------------------------------------------------------------- |
| `PORT`           | İxtiyari; standart `5000`, 1–65535 arası port                                                                 |
| `MONGO_URI`      | Tələb olunur; backend-in MongoDB bağlantısı, frontend-ə ötürülmür                                             |
| `JWT_SECRET`     | Authentication üçün tələb olunur; ən az 32 simvol, sabit və gizli saxlanır                                    |
| `JWT_EXPIRES_IN` | İxtiyari; standart `7d`, məsələn `1h` və ya `7d`                                                              |
| `CLIENT_URL`     | Müştəri frontend-inin dəqiq origin-i; standart `http://localhost:5500`; bir neçə origin vergüllə ayrıla bilər |
| `ADMIN_ORIGIN`   | Yalnız mövcud admin interfeysinin etibarlı origin-ləri; müştəri JWT axınının əvəzi deyil                      |
| `NODE_ENV`       | İxtiyari işləmə mühiti; adi lokal iş üçün dəyişmək lazım deyil                                                |

Origin scheme + host + port deməkdir: `http://localhost:5173`. Sonuna `/` əlavə etməyin. `localhost` ilə `127.0.0.1` fərqli origin-dir. Backend-in `.env` faylını dəyişəndə serveri yenidən başladın.

`.env.example` faylındakı `ADMIN_SESSION_DAYS=365`, `ADMIN_SESSION_ABSOLUTE_DAYS=730`, `ADMIN_SESSION_PRODUCTION_DAYS=7`, `ADMIN_SESSION_PRODUCTION_ABSOLUTE_DAYS=30` yalnız admin sessiyalarına aiddir və ixtiyaridir. Absolute müddət adi müddətdən az ola bilməz. Müştəri frontend-i üçün onları dəyişməyə və ya admin hesabı yaratmağa ehtiyac yoxdur.

### 2.3. MongoDB Atlas

1. Müəllimin verdiyi sınaq klasterindən və ya ayrıca tədris bazasından istifadə edin.
2. Atlas-da bazaya giriş hüququ olan Database User olmalıdır; bu, saytın müştəri hesabından fərqlidir.
3. Network Access-də cari IP-nizin girişinə icazə verilməlidir.
4. Drivers bağlantı mətnini götürüb `MONGO_URI`-yə yazın; baza adını, istifadəçi adını və parolu düzgün yerləşdirin. Paroldakı xüsusi simvollar URL-encoded olmalıdır.
5. Bağlantı məlumatını Git-ə, React `.env`-inə və ya ekran görüntüsünə qoymayın.

Tələbə frontend-i Atlas-a birbaşa bağlanmır. O, yalnız HTTP API-yə sorğu göndərir.

<a id="atlas-dns"></a>

### Atlas üçün ixtiyari DNS konfiqurasiyası

Atlas aktiv olsa da Node.js `querySrv ECONNREFUSED` xətası verirsə və seçdiyiniz DNS serverlərinə şəbəkədən giriş varsa, backend-in mövcud `.env` faylına bu sətri əlavə edin:

```env
DNS_SERVERS=8.8.8.8,8.8.4.4
```

Dəyər vergüllə ayrılmış IPv4/IPv6 ünvanları olmalıdır; boş element, hostname və port qəbul edilmir. Dəyişən yazılmayıbsa və ya boşdursa sistem resolver-i saxlanır. Serveri yenidən başladın. Bu parametr yalnız həmin Node prosesinə aiddir; Windows DNS ayarları və TLS yoxlaması dəyişmir, administrator hüququ tələb olunmur. `.env` faylını frontend-ə və Git-ə qoymayın.

Layihənin kökündə işlədin:

```powershell
npm run db:diagnose -- --tls
npm run dev
```

İlk əmr yalnız DNS/TLS və baza bağlantısı/oxuma icazələrini yoxlayır; məlumat yazmır. Uğurlu diaqnostikadan sonra ikinci əmr backend-i başladır. Logda `dns.configured`, `dnsMode: custom` və seçilən ünvanlar görünür; parametr yoxdursa `dnsMode: system` görünür. Yanlış dəyərdə `dns.configuration_invalid` verilir və bağlantı qurulmur. Seed, admin və miqrasiya əmrləri də eyni parametri avtomatik oxuyur; DNS problemini düzəltmək üçün onları işlətməyin.

Yalnız cari PowerShell sessiyasında yoxlamaq üçün:

```powershell
$env:DNS_SERVERS = "8.8.8.8,8.8.4.4"
npm run db:diagnose -- --tls
Remove-Item Env:DNS_SERVERS
```

Daimi lokal konfiqurasiya üçün `.env` sətrini saxlayın. PowerShell mühit dəyişəni `.env` dəyərindən üstün olur. Parametri siləndən sonra yeni Node prosesi başladın ki, standart resolver istifadə olunsun.

### 2.4. Demo məlumat və seed

Hazır bazada məhsullar varsa seed lazım deyil. `npm run seed` kateqoriya/kolleksiyaları slug-a, demo məhsulları köhnə `id` sahəsinə görə əlavə edir və uyğun qeydlərin verilmiş sahələrini `$set` ilə yeniləyə bilər. Bazanı drop etmir, siyahıda olmayan qeydləri və istifadəçiləri silmir; buna baxmayaraq **mövcud məlumatı dəyişə bilər**.

Yalnız ayrıca tədris bazasında, müəllimin razılığı və düzgün dataset olduqda istifadə edilən əmr:

```powershell
npm run seed
```

**Hazırkı qeyd:** `data/products.json` daxilində MOD-001 üçün kateqoriya referansı ilə `data/categories.json` arasında `blouses-and-top` / `top-and-blouses` uyğunsuzluğu var. `npm run check` və seed validation bu səbəbdən dayana bilər. Skript məlumatı yazmazdan əvvəl bütün dataset-i yoxlayır. Tələbə problemi müəllimə bildirməlidir; bu sənəd üçün seed işlədilməyib və dataset dəyişdirilməyib.

### 2.5. Server və Swagger

İnkişaf zamanı:

```powershell
npm run dev
```

Adi başlatma üçün alternativ:

```powershell
npm start
```

Backend bazaya qoşulduqdan sonra portu açır. Yoxlama ünvanları: [Swagger](http://localhost:5000/api/docs/), [Health](http://localhost:5000/api/health), [Readiness](http://localhost:5000/api/ready). Server başlamırsa terminaldakı mesajı yoxlayın; yanlış MongoDB məlumatı frontend kodu ilə düzəlmir.

Yeni typed checkout üçün Bundle/CheckoutReceipt indeksləri və replica set dəstəyi lazımdır. Hazırlığı müəllim və ya backend məsulu etməlidir. `npm run bundles:indexes` yalnız planı göstərən dry run-dır. Atlas-da `--apply` əmri tələbənin özbaşına işlətməsi üçün deyil.

<a id="base-url"></a>

## 3. API Base URL

| Ünvan              | Nümunə                                   | Nə üçün?                   |
| ------------------ | ---------------------------------------- | -------------------------- |
| Backend server URL | `http://localhost:5000`                  | Serverin əsas ünvanı       |
| API Base URL       | `http://localhost:5000/api`              | JSON endpoint-ləri         |
| Statik şəkil URL   | `http://localhost:5000/images/pants.png` | Şəkil faylı; `/api` yoxdur |
| Swagger URL        | `http://localhost:5000/api/docs/`        | API-ni brauzerdə yoxlamaq  |

React Vite layihəsinin `.env` faylına yalnız açıq URL-lər yazılır:

```env
VITE_API_URL=http://localhost:5000/api
VITE_IMAGE_URL=http://localhost:5000
```

`VITE_` dəyişənləri frontend paketində görünür. Buraya `MONGO_URI`, `JWT_SECRET`, baza parolu və admin məlumatı yazmayın. Bunlar tələbə frontend-i üçün təklif olunan dəyişən adlarıdır, backend-in məcburi dəyişənləri deyil. Dəyişiklikdən sonra Vite dev server-i yenidən başladın.

<a id="axios"></a>

## 4. Axios konfiqurasiyası

Öz frontend qovluğunuzda Axios quraşdırın:

```bash
npm install axios
```

`src/api.js`: `baseURL` bütün API sorğularının başlanğıcıdır. Bir instance istifadə etməklə hər sorğuda tam ünvan yazmırsınız.

```javascript
import axios from "axios";

const api = axios.create({
  baseURL: import.meta.env.VITE_API_URL || "http://localhost:5000/api",
});

export default api;
```

`api.get("/products")` nəticədə `http://localhost:5000/api/products` ünvanına gedir. Yenidən `"/api/products"` yazmaq `/api/api/products` səhvinə səbəb ola bilər. Müştəri endpoint-ləri Bearer token istifadə etdiyindən `withCredentials: true` tələb olunmur. Admin HttpOnly cookie axını ayrıca sistemdir.

Axios-da `response.data` bütün JSON cavabdır, məhsul siyahısı isə `response.data.data` olur. Fetch-də `const result = await response.json()` etdikdən sonra siyahı `result.data` olur. Fetch HTTP 400/500 üçün özü exception atmır; `response.ok` yoxlanmalıdır.

<a id="endpointler"></a>

## 5. Bütün API endpoint-lərinin siyahısı

**15 müştəri/public biznes endpoint-i + 6 köməkçi əməliyyat = 21 sənədləşdirilmiş Method/Endpoint cütü.** Modiweek üçün ayrıca route yoxdur; mövcud collection və product endpoint-ləri istifadə edilir. `/api/docs/` HTML, şəkil və video ünvanları isə fayl qaytarır; qalan biznes endpoint-ləri JSON verir.

| HTTP Method | Endpoint                       | Təyinatı                              | Authentication |
| ----------- | ------------------------------ | ------------------------------------- | -------------- |
| GET         | `/api/products`                | Məhsul siyahısı                       | Xeyr           |
| GET         | `/api/products/filters`        | Dinamik filter seçimləri              | Xeyr           |
| GET         | `/api/products/:id`            | Məhsul detalları                      | Xeyr           |
| GET         | `/api/products/slug/:slug`     | Məhsulun açıq slug ünvanı             | Xeyr           |
| GET         | `/api/categories`              | Kateqoriyalar                         | Xeyr           |
| GET         | `/api/categories/:category`    | Kateqoriya və məhsulları              | Xeyr           |
| GET         | `/api/collections`             | Kolleksiyalar və Modiweek metadata-sı | Xeyr           |
| GET         | `/api/collections/:collection` | Kolleksiya və məhsulları              | Xeyr           |
| GET         | `/api/bundles`                 | Aktiv bundle siyahısı                 | Xeyr           |
| GET         | `/api/bundles/:id`             | Bundle detalları                      | Xeyr           |
| GET         | `/api/bundles/slug/:slug`      | Bundle slug detalları                 | Xeyr           |
| POST        | `/api/auth/register`           | Müştəri qeydiyyatı                    | Xeyr           |
| POST        | `/api/auth/login`              | Müştəri girişi                        | Xeyr           |
| GET         | `/api/auth/me`                 | Cari müştəri                          | Bearer JWT     |
| POST        | `/api/payment/checkout`        | Demo checkout                         | Bearer JWT     |
| GET         | `/api/health`                  | Prosesin işləməsi                     | Xeyr           |
| GET         | `/api/ready`                   | Baza hazırlığı                        | Xeyr           |
| GET         | `/images/:filename`            | Statik şəkil                          | Xeyr           |
| GET         | `/videos/:filename`            | Yayımlanmış MP4; Range və 206 dəstəyi | Xeyr           |
| HEAD        | `/videos/:filename`            | Video header-ləri, body olmadan       | Xeyr           |
| GET         | `/api/docs/`                   | Swagger interfeysi                    | Xeyr           |

GET sorğularında Request Body göndərilmir. JSON göndərilən POST sorğularında `Content-Type: application/json` lazımdır; Axios adi object göndəriləndə bunu özü qurur. Public sorğularda token tələb olunmur. Bütün nümunələrdəki ümumi 403 CORS və 503 baza xətaları [Error Handling](#errors) bölməsində izah olunur.

<a id="products"></a>

## 6. Products API

### `GET /api/products`

**Təyinatı:** Məhsulları backend-də filter, sort və Pagination ilə oxuyur. "Bütün məhsullar" bir sorğuda bütün bazanı endirmək demək deyil; səhifələrdən istifadə edin.

**Request URL:** `http://localhost:5000/api/products?page=1&limit=12`

**Parameters və Headers:** Bütün Product Query Parameters [12-ci bölmədə](#filtering) verilib; hamısı ixtiyaridir. Standartlar: page=1, limit=12, sort=newest. Body və token yoxdur.

**Axios nümunəsi:**

```javascript
import api from "./api";
const response = await api.get("/products?page=1&limit=12");
console.log(response.data);
```

**Fetch API nümunəsi:**

```javascript
const response = await fetch(
  "http://localhost:5000/api/products?page=1&limit=12",
);
const result = await response.json();
if (!response.ok) throw new Error(result.message || "Sorğu alınmadı");
console.log(result);
```

**Response nümunəsi — qısaldılmış:**

```json
{
  "success": true,
  "data": [
    {
      "_id": "507f1f77bcf86cd799439011",
      "name": "Wide Leg Pants - Navy",
      "slug": "wide-leg-pants-navy",
      "images": ["/images/linen-wrap-top-front.svg"],
      "price": 160,
      "discountEnabled": true,
      "discountPercentage": 20,
      "discountedPrice": 128,
      "finalPrice": 128,
      "discountAmount": 32,
      "inStock": true,
      "videos": []
    }
  ],
  "pagination": {
    "page": 1,
    "limit": 12,
    "total": 1,
    "totalPages": 1,
    "hasNextPage": false,
    "hasPrevPage": false
  }
}
```

**Response izahı:** Axios-da siyahı `response.data.data`, metadata `response.data.pagination`-dır. `data` həmişə array-dir. Siyahıda `bundles` gözləməyin; bu, Product Details məlumatıdır.

**Frontend-də istifadə sahəsi:** Home Page, Product Listing Page, Search Results Page.

**Mümkün xətalar:** 400 yanlış query; 503 baza əlçatan deyil. Heç nə tapılmaması 200 və boş array-dir.

Məhsul kartında `_id` React `key` və API bağlantısı, `name` başlıq, `images[0]` şəkil, `finalPrice` qiymət üçündür. `sizes` göstərilə bilən ölçülərdir; hər ölçü üçün ayrıca stok olduğunu düşünməyin.

<a id="product-details"></a>

## 7. Product Details API

### `GET /api/products/:id`

**Təyinatı:** Bir məhsulun tam detalları, əlaqəli rənglər və aktiv bundle-larını verir.

**Request URL:** `http://localhost:5000/api/products/507f1f77bcf86cd799439011`

**Parameters və Headers:** Path `id`: tələb olunur, əsas seçim 24 simvolluq MongoDB `_id` string-dir. Mövcud `MOD-...` alias-ları və uyğun slug da bu route-da dəstəklənir; yeni kodda `_id` və ya açıq slug route-u istifadə edin. Query/Body nəzərdə tutulmayıb.

**Axios nümunəsi:**

```javascript
import api from "./api";
const response = await api.get("/products/507f1f77bcf86cd799439011");
console.log(response.data);
```

**Fetch API nümunəsi:**

```javascript
const response = await fetch(
  "http://localhost:5000/api/products/507f1f77bcf86cd799439011",
);
const result = await response.json();
if (!response.ok) throw new Error(result.message || "Sorğu alınmadı");
console.log(result);
```

**Response nümunəsi:**

```json
{
  "success": true,
  "data": {
    "_id": "507f1f77bcf86cd799439011",
    "name": "Wide Leg Pants - Navy",
    "subtitle": "Gündəlik rahat seçim",
    "slug": "wide-leg-pants-navy",
    "description": "Yüngül və rahat geyim.",
    "price": 160,
    "currency": "USD",
    "discountEnabled": true,
    "discountPercentage": 20,
    "discountedPrice": 128,
    "finalPrice": 128,
    "discountAmount": 32,
    "category": "pants",
    "collections": ["new-in"],
    "images": ["/images/linen-wrap-top-front.svg"],
    "productImages": ["/images/linen-wrap-top-front.svg"],
    "colors": ["Navy"],
    "colorOptions": [
      {
        "name": "Navy",
        "hex": "#142D4E"
      }
    ],
    "colorVariants": [
      {
        "name": "Navy",
        "slug": "navy",
        "hex": "#142D4E",
        "images": ["/images/linen-wrap-top-front.svg"],
        "productId": "507f1f77bcf86cd799439011",
        "productName": "Wide Leg Pants - Navy",
        "productSlug": "wide-leg-pants-navy",
        "price": 160,
        "currency": "USD",
        "discountEnabled": true,
        "discountPercentage": 20,
        "discountedPrice": 128,
        "finalPrice": 128,
        "discountAmount": 32,
        "videos": []
      },
      {
        "name": "Copper",
        "slug": "copper",
        "hex": "#B87333",
        "images": ["/images/linen-wrap-top-front.svg"],
        "productId": "507f1f77bcf86cd799439012",
        "productName": "Wide Leg Pants - Copper",
        "productSlug": "wide-leg-pants-copper",
        "price": 90,
        "currency": "USD",
        "discountEnabled": false,
        "discountPercentage": 0,
        "discountedPrice": null,
        "finalPrice": 90,
        "discountAmount": 0,
        "videos": []
      }
    ],
    "defaultColor": "navy",
    "sizes": ["S", "M", "L"],
    "stockQuantity": 10,
    "inStock": true,
    "careInstructions": "Soyuq suda yuyun.",
    "fitting": "Rahat kəsim",
    "productDetailsDescription": "Məhsula aid ətraflı məlumat.",
    "productDetails": ["Yan bağlama"],
    "shippingAndReturns": "Mağazanın çatdırılma qaydasına baxın.",
    "isNew": true,
    "isBestSeller": false,
    "modiweekDays": [],
    "productGroupId": "507f1f77bcf86cd799439011",
    "groupSlug": "wide-leg-pants",
    "baseProductName": "Wide Leg Pants",
    "colorCount": 2,
    "createdAt": "2026-12-01T09:00:00.000Z",
    "updatedAt": "2026-12-01T09:00:00.000Z",
    "bundles": [
      {
        "_id": "607f1f77bcf86cd799439011",
        "name": "Summer Essentials",
        "subtitle": "Yay üçün seçim",
        "slug": "summer-essentials",
        "description": "Birlikdə seçilmiş geyimlər.",
        "images": ["/images/linen-wrap-top-front.svg"],
        "price": 220,
        "currency": "USD",
        "discountEnabled": true,
        "discountPercentage": 20,
        "discountedPrice": 176,
        "finalPrice": 176,
        "discountAmount": 44,
        "individualOriginalPriceTotal": 250,
        "individualFinalPriceTotal": 218,
        "totalSavings": 42,
        "isActive": true,
        "productCount": 2,
        "inStock": true,
        "availableQuantity": 8,
        "createdAt": "2026-12-01T09:00:00.000Z",
        "updatedAt": "2026-12-01T09:00:00.000Z",
        "videos": []
      }
    ],
    "videos": []
  }
}
```

**Response izahı:** Məhsul `response.data.data`-dır. `colorVariants` müstəqil rəng məhsullarına keçid verir. `bundles` heç biri yoxdursa `[]` olur və yalnız aktiv bundle xülasələri saxlayır; içində yenidən tam products yoxdur.

**Frontend-də istifadə sahəsi:** Product Details Page, rəng seçimi, əlaqəli bundle kartları.

**Mümkün xətalar:** 404 məhsul yoxdur/arxivlənib və ya ID düzgün deyil; 503 baza xətası.

### `GET /api/products/slug/:slug`

**Təyinatı:** Eyni Product Details məlumatını SEO üçün uyğun slug ilə alır.

**Request URL:** `http://localhost:5000/api/products/slug/wide-leg-pants-navy`

**Parameters və Headers:** Path `slug`: tələb olunan kiçik hərf/rəqəm/defis string-i, ən çox 120 simvol. Slug məhsul Response-undan götürülür. Query/Body yoxdur.

**Axios nümunəsi:**

```javascript
import api from "./api";
const response = await api.get("/products/slug/wide-leg-pants-navy");
console.log(response.data);
```

**Fetch API nümunəsi:**

```javascript
const response = await fetch(
  "http://localhost:5000/api/products/slug/wide-leg-pants-navy",
);
const result = await response.json();
if (!response.ok) throw new Error(result.message || "Sorğu alınmadı");
console.log(result);
```

**Response nümunəsi — qısaldılmış:**

```json
{
  "success": true,
  "data": {
    "_id": "507f1f77bcf86cd799439011",
    "name": "Wide Leg Pants - Navy",
    "slug": "wide-leg-pants-navy",
    "images": ["/images/linen-wrap-top-front.svg"],
    "finalPrice": 128,
    "colorVariants": [
      {
        "name": "Navy",
        "slug": "navy",
        "hex": "#142D4E",
        "images": ["/images/linen-wrap-top-front.svg"],
        "productId": "507f1f77bcf86cd799439011",
        "productName": "Wide Leg Pants - Navy",
        "productSlug": "wide-leg-pants-navy",
        "price": 160,
        "currency": "USD",
        "discountEnabled": true,
        "discountPercentage": 20,
        "discountedPrice": 128,
        "finalPrice": 128,
        "discountAmount": 32,
        "videos": []
      },
      {
        "name": "Copper",
        "slug": "copper",
        "hex": "#B87333",
        "images": ["/images/linen-wrap-top-front.svg"],
        "productId": "507f1f77bcf86cd799439012",
        "productName": "Wide Leg Pants - Copper",
        "productSlug": "wide-leg-pants-copper",
        "price": 90,
        "currency": "USD",
        "discountEnabled": false,
        "discountPercentage": 0,
        "discountedPrice": null,
        "finalPrice": 90,
        "discountAmount": 0,
        "videos": []
      }
    ],
    "bundles": [
      {
        "_id": "607f1f77bcf86cd799439011",
        "name": "Summer Essentials",
        "subtitle": "Yay üçün seçim",
        "slug": "summer-essentials",
        "description": "Birlikdə seçilmiş geyimlər.",
        "images": ["/images/linen-wrap-top-front.svg"],
        "price": 220,
        "currency": "USD",
        "discountEnabled": true,
        "discountPercentage": 20,
        "discountedPrice": 176,
        "finalPrice": 176,
        "discountAmount": 44,
        "individualOriginalPriceTotal": 250,
        "individualFinalPriceTotal": 218,
        "totalSavings": 42,
        "isActive": true,
        "productCount": 2,
        "inStock": true,
        "availableQuantity": 8,
        "createdAt": "2026-12-01T09:00:00.000Z",
        "updatedAt": "2026-12-01T09:00:00.000Z",
        "videos": []
      }
    ],
    "videos": []
  }
}
```

**Response izahı:** Bu, fərqli məhsul tipi deyil; `_id` route-u ilə eyni detail serializer işləyir. Slug-da rəng məhsulunun öz slug-ı istifadə olunur.

**Frontend-də istifadə sahəsi:** SEO ünvanlı Product Details Page.

**Mümkün xətalar:** 404 slug tapılmır və ya formatı uyğun deyil; 503 baza xətası.

### Product sahələri

| Property                                                       | Data Type                           | İzahı                                                         | Frontend-də istifadəsi                  |
| -------------------------------------------------------------- | ----------------------------------- | ------------------------------------------------------------- | --------------------------------------- |
| `_id`                                                          | string                              | Əsas MongoDB identifikatoru                                   | Link, key, checkout productId           |
| `id`                                                           | string, bəzən yoxdur                | Qorunan köhnə MOD alias-ı                                     | Yeni kod üçün əsas deyil                |
| `name`, `subtitle`, `description`                              | string; subtitle ixtiyari           | Ad, qısa altbaşlıq, təsvir                                    | Başlıq və mətn                          |
| `slug`                                                         | string                              | Məhsulun URL adı                                              | SEO keçidi                              |
| `price`, `currency`                                            | number, string                      | İlkin qiymət, USD                                             | Endirimsiz qiymət                       |
| `discountEnabled`, `discountPercentage`                        | boolean, number                     | Endirim konfiqurasiyası                                       | Badge və status                         |
| `discountedPrice`, `finalPrice`, `discountAmount`              | number/null, number, number         | Serverin hesabladığı qiymətlər                                | Qiymət bloku                            |
| `category`, `collections`                                      | string, string[]                    | Mövcud taxonomy slug-ları                                     | Naviqasiya və filter                    |
| `videos`                                                       | string[]                            | Ayrı, sıralanmış, yayımlanmış MP4 URL-ləri; video yoxdursa [] | HTML5 video player                      |
| `images`, `productImages`                                      | string[]                            | Əsas qalereya; ikinci sahə uyğunluq alias-ıdır                | img və qalereya                         |
| `colors`, `colorOptions`                                       | string[], object[]                  | Əsas rəng adı, name/hex                                       | Swatch                                  |
| `colorVariants`, `defaultColor`                                | object[], string                    | Rəng keçidləri və əsas rəng slug-ı                            | Başqa rəngin detail-inə keçid           |
| `productGroupId`, `groupSlug`, `baseProductName`, `colorCount` | ixtiyari string/number              | Müstəqil rəngləri əlaqələndirən metadata                      | Oxşar rənglərin təqdimatı               |
| `sizes`, `inStock`, `stockQuantity`                            | string[], boolean, number           | Təklif olunan ölçülər və ümumi stok                           | Ölçü və mövcudluq                       |
| `careInstructions`, `fitting`, `shippingAndReturns`            | string                              | Qulluq, oturuş, çatdırılma mətnləri                           | Accordion bölmələri                     |
| `productDetails`                                               | string[]                            | Mövcud detail sətirləri                                       | Siyahı                                  |
| `productDetailsDescription`                                    | ixtiyari string                     | Məhsula məxsus ayrıca uzun mətn                               | Product Detail accordion                |
| `modiweekDays`                                                 | string[]                            | Modiweek gün slug-ları                                        | Gün filter-i                            |
| `isNew`, `isBestSeller`                                        | boolean                             | Ticarət etiketləri                                            | Badge; query parametri kimi göndərməyin |
| `bundles`                                                      | object[], yalnız detail             | Aktiv bundle xülasələri                                       | Əlaqəli bundle kartları                 |
| `createdAt`, `updatedAt`                                       | tarix string-i                      | Saxlanmış tarixlər                                            | Tarix göstərilməsi                      |
| `material`                                                     | yalnız bəzi legacy qeydlərdə string | Köhnə saxlanmış məlumat; yeni yazı sahəsi deyil               | Olmasına məcburi arxalanmayın           |

Hər rəng ayrıca Product-dur: öz `_id`, slug, qiymət və stoku var. `colorVariants` daxilində `productId`, `productSlug`, `productName`, `name`, `slug`, `hex`, `images` və həmin məhsulun qiymət sahələri ola bilər. Müstəqil rəngdə `productId` ilə yeni detail sorğusu edin. Legacy qalereyada `productId` yoxdursa həmin `images` ilə lokal qalereya dəyişmək olar. Məhsulları qrup üzrə bir kart kimi saymaq backend Pagination nəticəsini dəyişər.

<a id="categories"></a>

## 8. Categories API

### `GET /api/categories`

**Təyinatı:** Bütün kateqoriyaları ad sırası ilə qaytarır.

**Request URL:** `http://localhost:5000/api/categories`

**Parameters və Headers:** Path, Query, Body və token nəzərdə tutulmayıb; bu siyahıda Pagination yoxdur.

**Axios nümunəsi:**

```javascript
import api from "./api";
const response = await api.get("/categories");
console.log(response.data);
```

**Fetch API nümunəsi:**

```javascript
const response = await fetch("http://localhost:5000/api/categories");
const result = await response.json();
if (!response.ok) throw new Error(result.message || "Sorğu alınmadı");
console.log(result);
```

**Response nümunəsi:**

```json
{
  "success": true,
  "data": [
    {
      "_id": "507f1f77bcf86cd799439010",
      "name": "Pants",
      "slug": "pants",
      "description": "Women's pants and trousers.",
      "image": "/images/pants.png",
      "videos": []
    }
  ]
}
```

**Response izahı:** Siyahı `response.data.data`-dır. `_id` baza identifikatoru, `slug` isə kateqoriya endpoint-inin yol dəyəridir. `image` ixtiyaridir; Category modelində `headerImage` yoxdur.

**Frontend-də istifadə sahəsi:** Menyu, Home Page kateqoriya kartları, filter naviqasiyası.

**Mümkün xətalar:** 503 baza problemi; boş taxonomy siyahısı array ola bilər.

### `GET /api/categories/:category`

**Təyinatı:** Kateqoriya metadata-sını və ona aid filterlənmiş məhsulları verir.

**Request URL:** `http://localhost:5000/api/categories/pants?sort=price_asc&page=1&limit=12`

**Parameters və Headers:** Path `category`: tələb olunan mövcud slug. Bütün Product Query Parameters dəstəklənir. Path scope sabitdir; query-də başqa kateqoriya seçmək bu sərhədi aradan qaldırmır.

**Axios nümunəsi:**

```javascript
import api from "./api";
const response = await api.get(
  "/categories/pants?sort=price_asc&page=1&limit=12",
);
console.log(response.data);
```

**Fetch API nümunəsi:**

```javascript
const response = await fetch(
  "http://localhost:5000/api/categories/pants?sort=price_asc&page=1&limit=12",
);
const result = await response.json();
if (!response.ok) throw new Error(result.message || "Sorğu alınmadı");
console.log(result);
```

**Response nümunəsi — qısaldılmış:**

```json
{
  "success": true,
  "data": {
    "category": {
      "_id": "507f1f77bcf86cd799439010",
      "name": "Pants",
      "slug": "pants",
      "description": "Women's pants and trousers.",
      "image": "/images/pants.png",
      "videos": []
    },
    "products": [
      {
        "_id": "507f1f77bcf86cd799439011",
        "name": "Wide Leg Pants - Navy",
        "slug": "wide-leg-pants-navy",
        "images": ["/images/linen-wrap-top-front.svg"],
        "finalPrice": 128,
        "videos": []
      }
    ]
  },
  "pagination": {
    "page": 1,
    "limit": 12,
    "total": 1,
    "totalPages": 1,
    "hasNextPage": false,
    "hasPrevPage": false
  }
}
```

**Response izahı:** Metadata `response.data.data.category`, məhsullar `response.data.data.products`, Pagination isə `response.data.pagination`-dır.

**Frontend-də istifadə sahəsi:** Category Page və kateqoriyaya görə məhsul siyahısı.

**Mümkün xətalar:** 404 kateqoriya yoxdur; 400 yanlış filter; 503 baza problemi.

<a id="collections"></a>

## 9. Collections API

### `GET /api/collections`

**Təyinatı:** Mövcud kolleksiyaları, şəkilləri və varsa nested items məlumatını verir.

**Request URL:** `http://localhost:5000/api/collections`

**Parameters və Headers:** Path, Query, Body və token nəzərdə tutulmayıb; Pagination yoxdur.

**Axios nümunəsi:**

```javascript
import api from "./api";
const response = await api.get("/collections");
console.log(response.data);
```

**Fetch API nümunəsi:**

```javascript
const response = await fetch("http://localhost:5000/api/collections");
const result = await response.json();
if (!response.ok) throw new Error(result.message || "Sorğu alınmadı");
console.log(result);
```

**Response nümunəsi:**

```json
{
  "success": true,
  "data": [
    {
      "_id": "507f1f77bcf86cd799439020",
      "name": "New In",
      "slug": "new-in",
      "description": "Discover our latest arrivals.",
      "image": "/images/new-in.png",
      "headerImage": "/images/header-new-in.png",
      "items": [],
      "videos": []
    }
  ]
}
```

**Response izahı:** Array `response.data.data`-dır. `image`, `headerImage` və `items` kolleksiya görünüşü üçündür. Hər item name, slug və ixtiyari image/headerImage saxlaya bilər.

**Frontend-də istifadə sahəsi:** Naviqasiya, collection kartları, Modiweek menyusu.

**Mümkün xətalar:** 503 baza problemi.

### `GET /api/collections/:collection`

**Təyinatı:** Bir kolleksiyanın metadata-sı və onun məhsullarını verir.

**Request URL:** `http://localhost:5000/api/collections/new-in?page=1&limit=12`

**Parameters və Headers:** Path `collection`: tələb olunan mövcud slug; `_id` göndərməyin. Bütün Product Query Parameters mövcuddur. Path scope sabit qalır.

**Axios nümunəsi:**

```javascript
import api from "./api";
const response = await api.get("/collections/new-in?page=1&limit=12");
console.log(response.data);
```

**Fetch API nümunəsi:**

```javascript
const response = await fetch(
  "http://localhost:5000/api/collections/new-in?page=1&limit=12",
);
const result = await response.json();
if (!response.ok) throw new Error(result.message || "Sorğu alınmadı");
console.log(result);
```

**Response nümunəsi — qısaldılmış:**

```json
{
  "success": true,
  "data": {
    "collection": {
      "_id": "507f1f77bcf86cd799439020",
      "name": "New In",
      "slug": "new-in",
      "description": "Discover our latest arrivals.",
      "image": "/images/new-in.png",
      "headerImage": "/images/header-new-in.png",
      "items": [],
      "videos": []
    },
    "products": [
      {
        "_id": "507f1f77bcf86cd799439011",
        "name": "Wide Leg Pants - Navy",
        "images": ["/images/linen-wrap-top-front.svg"],
        "finalPrice": 128,
        "videos": []
      }
    ]
  },
  "pagination": {
    "page": 1,
    "limit": 12,
    "total": 1,
    "totalPages": 1,
    "hasNextPage": false,
    "hasPrevPage": false
  }
}
```

**Response izahı:** Metadata `response.data.data.collection`, məhsullar `response.data.data.products`, Pagination `response.data.pagination`-dır.

**Frontend-də istifadə sahəsi:** Collection Page, yeni gələnlər, uyğun header şəkli.

**Mümkün xətalar:** 404 kolleksiya yoxdur; 400 yanlış query; 503 baza problemi.

<a id="modiweek"></a>

## 10. Modiweek API

Modiweek ayrıca model/route deyil: mövcud `modiweek` kolleksiyası və onun `items` array-i istifadə edilir. `/api/modiweek`, `/api/modiweek/monday` və ayrıca nested item detail endpoint-i yoxdur.

Metadata və gün məhsullarının tam URL nümunəsi: `http://localhost:5000/api/collections/modiweek?day=monday&page=1&limit=12`. `day` ixtiyari gün slug-ıdır; real günləri `collection.items`-dən oxuyun.

```javascript
import api from "./api";
const response = await api.get("/collections/modiweek", {
  params: { day: "monday", page: 1, limit: 12 },
});
const days = response.data.data.collection.items;
const products = response.data.data.products;
```

```javascript
const response = await fetch(
  "http://localhost:5000/api/collections/modiweek?day=monday&page=1&limit=12",
);
const result = await response.json();
if (!response.ok) throw new Error(result.message);
console.log(result.data.collection.items, result.data.products);
```

Qısaldılmış Response quruluşu:

```json
{
  "success": true,
  "data": {
    "collection": {
      "_id": "507f1f77bcf86cd799439020",
      "name": "Modiweek",
      "slug": "modiweek",
      "image": "/images/modiweek.png",
      "headerImage": "/images/header-modiweek.png",
      "items": [
        {
          "name": "Monday",
          "slug": "monday",
          "image": "/images/monday.png",
          "headerImage": "/images/header-monday.png"
        }
      ],
      "videos": []
    },
    "products": []
  },
  "pagination": {
    "page": 1,
    "limit": 12,
    "total": 0,
    "totalPages": 0,
    "hasNextPage": false,
    "hasPrevPage": false
  }
}
```

Gün kartı üçün `items[i].image`, gün başlığı üçün `items[i].headerImage` istifadə edin. Məhsul sorğusunda `collection=modiweek&day=monday`, sabit gün səhifəsinin facet sorğusunda isə `scopeCollection=modiweek&scopeDay=monday` göndərin. Kolleksiya mövcud deyilsə 404, yanlış query üçün 400 olur; günə məhsul təyin edilməyibsə boş array normal nəticədir.

<a id="bundles"></a>

## 11. Bundles API

**Product** tək rəng məhsuludur. **Collection** məhsulların qruplaşdırıldığı naviqasiya/taxonomy anlayışıdır və ayrıca qiymətə satılmır. **Bundle** isə mövcud məhsullardan ibarət, öz qiyməti olan satın alına bilən kombinasiyadır. `collections/bundles` köhnə taxonomy metadata-sı ola bilər; satın alına bilən kartlar üçün `/bundles` istifadə edin.

### `GET /api/bundles`

**Təyinatı:** Yalnız aktiv/published bundle xülasələrini qaytarır.

**Request URL:** `http://localhost:5000/api/bundles?inStock=true&page=1&limit=12`

**Parameters və Headers:** İxtiyari Query: `search` string, `page`=1, `limit`=12 (max 100), `inStock` və `onSale` true/false. Page max 1000000, raw query max 200 simvol. Public sorğuda `isActive` qəbul edilmir. Product sort/category/color/size filter-ləri burada yoxdur.

**Axios nümunəsi:**

```javascript
import api from "./api";
const response = await api.get("/bundles?inStock=true&page=1&limit=12");
console.log(response.data);
```

**Fetch API nümunəsi:**

```javascript
const response = await fetch(
  "http://localhost:5000/api/bundles?inStock=true&page=1&limit=12",
);
const result = await response.json();
if (!response.ok) throw new Error(result.message || "Sorğu alınmadı");
console.log(result);
```

**Response nümunəsi:**

```json
{
  "success": true,
  "data": [
    {
      "_id": "607f1f77bcf86cd799439011",
      "name": "Summer Essentials",
      "subtitle": "Yay üçün seçim",
      "slug": "summer-essentials",
      "description": "Birlikdə seçilmiş geyimlər.",
      "images": ["/images/linen-wrap-top-front.svg"],
      "price": 220,
      "currency": "USD",
      "discountEnabled": true,
      "discountPercentage": 20,
      "discountedPrice": 176,
      "finalPrice": 176,
      "discountAmount": 44,
      "individualOriginalPriceTotal": 250,
      "individualFinalPriceTotal": 218,
      "totalSavings": 42,
      "isActive": true,
      "productCount": 2,
      "inStock": true,
      "availableQuantity": 8,
      "createdAt": "2026-12-01T09:00:00.000Z",
      "updatedAt": "2026-12-01T09:00:00.000Z",
      "videos": []
    }
  ],
  "pagination": {
    "page": 1,
    "limit": 12,
    "total": 1,
    "totalPages": 1
  }
}
```

**Response izahı:** Siyahıda products yoxdur. `productCount`, `inStock`, `availableQuantity` istifadə edin. Bundle Pagination hazırda yalnız dörd sahədir; Product Pagination-dakı iki boolean burada yoxdur.

**Frontend-də istifadə sahəsi:** Bundle Listing Page və bundle kartları.

**Mümkün xətalar:** 400 naməlum/yanlış query; 503 baza problemi. Hələ bundle yaradılmayıbsa boş siyahı mümkündür.

### `GET /api/bundles/:id`

**Təyinatı:** Bir aktiv bundle və onun daxilindəki məhsul xülasələrini verir.

**Request URL:** `http://localhost:5000/api/bundles/607f1f77bcf86cd799439011`

**Parameters və Headers:** Path `id`: tələb olunan Bundle ObjectId; eyni route slug da qəbul edir. Query/Body nəzərdə tutulmayıb.

**Axios nümunəsi:**

```javascript
import api from "./api";
const response = await api.get("/bundles/607f1f77bcf86cd799439011");
console.log(response.data);
```

**Fetch API nümunəsi:**

```javascript
const response = await fetch(
  "http://localhost:5000/api/bundles/607f1f77bcf86cd799439011",
);
const result = await response.json();
if (!response.ok) throw new Error(result.message || "Sorğu alınmadı");
console.log(result);
```

**Response nümunəsi:**

```json
{
  "success": true,
  "data": {
    "_id": "607f1f77bcf86cd799439011",
    "name": "Summer Essentials",
    "subtitle": "Yay üçün seçim",
    "slug": "summer-essentials",
    "description": "Birlikdə seçilmiş geyimlər.",
    "images": ["/images/linen-wrap-top-front.svg"],
    "price": 220,
    "currency": "USD",
    "discountEnabled": true,
    "discountPercentage": 20,
    "discountedPrice": 176,
    "finalPrice": 176,
    "discountAmount": 44,
    "individualOriginalPriceTotal": 250,
    "individualFinalPriceTotal": 218,
    "totalSavings": 42,
    "isActive": true,
    "productCount": 2,
    "inStock": true,
    "availableQuantity": 8,
    "createdAt": "2026-12-01T09:00:00.000Z",
    "updatedAt": "2026-12-01T09:00:00.000Z",
    "products": [
      {
        "productId": "507f1f77bcf86cd799439011",
        "quantity": 1,
        "product": {
          "_id": "507f1f77bcf86cd799439011",
          "name": "Wide Leg Pants - Navy",
          "subtitle": "Gündəlik rahat seçim",
          "slug": "wide-leg-pants-navy",
          "images": ["/images/linen-wrap-top-front.svg"],
          "colors": ["Navy"],
          "colorOptions": [
            {
              "name": "Navy",
              "hex": "#142D4E"
            }
          ],
          "defaultColor": "navy",
          "sizes": ["S", "M", "L"],
          "stockQuantity": 10,
          "inStock": true,
          "price": 160,
          "currency": "USD",
          "discountEnabled": true,
          "discountPercentage": 20,
          "discountedPrice": 128,
          "finalPrice": 128,
          "discountAmount": 32,
          "videos": []
        }
      },
      {
        "productId": "507f1f77bcf86cd799439012",
        "quantity": 1,
        "product": {
          "_id": "507f1f77bcf86cd799439012",
          "name": "Wide Leg Pants - Copper",
          "subtitle": "Gündəlik rahat seçim",
          "slug": "wide-leg-pants-copper",
          "images": ["/images/linen-wrap-top-front.svg"],
          "colors": ["Copper"],
          "colorOptions": [
            {
              "name": "Copper",
              "hex": "#B87333"
            }
          ],
          "defaultColor": "copper",
          "sizes": ["S", "M", "L"],
          "stockQuantity": 8,
          "inStock": true,
          "price": 90,
          "currency": "USD",
          "discountEnabled": false,
          "discountPercentage": 0,
          "discountedPrice": null,
          "finalPrice": 90,
          "discountAmount": 0,
          "videos": []
        }
      }
    ],
    "videos": []
  }
}
```

**Response izahı:** `products[i].quantity` bir bundle üçün tələb olunan saydır. Məhsul məlumatı `products[i].product`-dədir; bəzi xaricdən pozulmuş/arxivli referanslarda null ola bilər. Burada məhsulun bütün accordion sahələrini gözləməyin; tam məhsul üçün Product Details sorğusu edin.

**Frontend-də istifadə sahəsi:** Bundle Details Page, məhsullar arası naviqasiya, bundle səbətə əlavə edilməsi.

**Mümkün xətalar:** 404 aktiv bundle tapılmır; 503 baza problemi.

### `GET /api/bundles/slug/:slug`

**Təyinatı:** Bundle detail-i açıq slug ünvanından alır.

**Request URL:** `http://localhost:5000/api/bundles/slug/summer-essentials`

**Parameters və Headers:** Path `slug`: tələb olunan string, real bundle Response-undan götürülür. Body yoxdur.

**Axios nümunəsi:**

```javascript
import api from "./api";
const response = await api.get("/bundles/slug/summer-essentials");
console.log(response.data);
```

**Fetch API nümunəsi:**

```javascript
const response = await fetch(
  "http://localhost:5000/api/bundles/slug/summer-essentials",
);
const result = await response.json();
if (!response.ok) throw new Error(result.message || "Sorğu alınmadı");
console.log(result);
```

**Response nümunəsi — qısaldılmış:**

```json
{
  "success": true,
  "data": {
    "_id": "607f1f77bcf86cd799439011",
    "name": "Summer Essentials",
    "slug": "summer-essentials",
    "images": ["/images/linen-wrap-top-front.svg"],
    "price": 220,
    "finalPrice": 176,
    "inStock": true,
    "availableQuantity": 8,
    "products": [
      {
        "productId": "507f1f77bcf86cd799439011",
        "quantity": 1,
        "product": {
          "_id": "507f1f77bcf86cd799439011",
          "name": "Wide Leg Pants - Navy",
          "subtitle": "Gündəlik rahat seçim",
          "slug": "wide-leg-pants-navy",
          "images": ["/images/linen-wrap-top-front.svg"],
          "colors": ["Navy"],
          "colorOptions": [
            {
              "name": "Navy",
              "hex": "#142D4E"
            }
          ],
          "defaultColor": "navy",
          "sizes": ["S", "M", "L"],
          "stockQuantity": 10,
          "inStock": true,
          "price": 160,
          "currency": "USD",
          "discountEnabled": true,
          "discountPercentage": 20,
          "discountedPrice": 128,
          "finalPrice": 128,
          "discountAmount": 32,
          "videos": []
        }
      },
      {
        "productId": "507f1f77bcf86cd799439012",
        "quantity": 1,
        "product": {
          "_id": "507f1f77bcf86cd799439012",
          "name": "Wide Leg Pants - Copper",
          "subtitle": "Gündəlik rahat seçim",
          "slug": "wide-leg-pants-copper",
          "images": ["/images/linen-wrap-top-front.svg"],
          "colors": ["Copper"],
          "colorOptions": [
            {
              "name": "Copper",
              "hex": "#B87333"
            }
          ],
          "defaultColor": "copper",
          "sizes": ["S", "M", "L"],
          "stockQuantity": 8,
          "inStock": true,
          "price": 90,
          "currency": "USD",
          "discountEnabled": false,
          "discountPercentage": 0,
          "discountedPrice": null,
          "finalPrice": 90,
          "discountAmount": 0,
          "videos": []
        }
      }
    ],
    "videos": []
  }
}
```

**Response izahı:** ObjectId detail-i ilə eyni quruluşdur. `data.products` içində təkrarlanan bundles əlaqəsi yoxdur.

**Frontend-də istifadə sahəsi:** SEO ünvanlı Bundle Details Page.

**Mümkün xətalar:** 404 slug yoxdur və ya bundle inactive-dir; 503 baza problemi.

| Sahə                           | İzahı                                                                   |
| ------------------------------ | ----------------------------------------------------------------------- |
| `price`, endirim sahələri      | Bundle-a ayrıca təyin olunan qiymət; məhsul endirimləri üstünə yığılmır |
| `individualOriginalPriceTotal` | Məhsulların ilkin qiymətləri × tələb olunan saylar                      |
| `individualFinalPriceTotal`    | Məhsulların cari qiymətləri × tələb olunan saylar                       |
| `totalSavings`                 | Cari ayrı-ayrı alış cəmi − bundle finalPrice; mənfi ola bilər           |
| `availableQuantity`            | Hər məhsul üçün floor(stock / tələb olunan say) nəticələrinin minimumu  |
| `isActive`, `productCount`     | Yayım statusu və fərqli məhsulların sayı                                |
| `products`                     | Yalnız detail-də ordered productId/quantity/product array-i             |

Məhsul detail-ində `bundles` onu ehtiva edən aktiv bundle-ları göstərir. Bundle-ı səbətdə `{ type: "bundle", bundleId: bundle._id, quantity: 1 }` kimi saxlayın. Checkout qaydaları [20-ci bölmədədir](#payment). Məhsulların ayrıca qiyməti bundle qiymətindən aşağıdırsa `totalSavings` mənfi ola bilər; frontend bunu süni olaraq endirim kimi göstərməməlidir.

<a id="filtering"></a>

## 12. Product Filtering

Query Parameters URL-in `?` işarəsindən sonrakı hissəsidir. Fərqli filter növləri AND ilə, eyni filter daxilində vergüllə verilən seçimlər OR ilə işləyir. Məsələn `category=pants&color=black,white&size=M,L`: Pants kateqoriyası, Black və ya White rəng, M və ya L ölçü. Məhsullar backend-də seçilir; bütün bazanı endirib frontend-də filterləməyin.

| Query Parameter        | Tip / standart        | İzahı                                                          |
| ---------------------- | --------------------- | -------------------------------------------------------------- |
| `category`             | string, ixtiyari      | Kateqoriya slug(lar)ı                                          |
| `collection`           | string, ixtiyari      | Kolleksiya slug(lar)ı                                          |
| `color`                | string, ixtiyari      | Məhsulun öz əsas rəng slug(lar)ı                               |
| `size`                 | string, ixtiyari      | Təklif olunan ölçü(lər)                                        |
| `day`                  | string, ixtiyari      | Modiweek gün slug(lar)ı                                        |
| `minPrice`, `maxPrice` | onluq rəqəm, ixtiyari | Cari satış qiyməti; 0–100000 USD, max 2 onluq rəqəm, min ≤ max |
| `onSale`               | true/false, ixtiyari  | Aktiv endirim və ya normal qiymət                              |
| `inStock`              | true/false, ixtiyari  | Mövcudluq flag-ı və müsbət ümumi stok; false bunun əksidir     |
| `search`               | string, ixtiyari      | Ad/təsvirdə hərfi axtarış; regex kimi icra olunmur             |
| `sort`                 | string, `newest`      | [Sort dəyərləri](#sorting)                                     |
| `page`                 | integer, 1            | 1–1000000                                                      |
| `limit`                | integer, 12           | 1–100                                                          |
| `scopeCategory`        | bir slug, ixtiyari    | Facet-lərdə çıxarılmayan sabit kateqoriya scope-u              |
| `scopeCollection`      | bir slug, ixtiyari    | Sabit kolleksiya scope-u                                       |
| `scopeDay`             | bir slug, ixtiyari    | Sabit gün scope-u                                              |

Hər raw query dəyəri ən çox 200 simvoldur. Multi-select maksimum 20 vergüllə ayrılmış token qəbul edir; boşluqlar təmizlənir, təkrar seçimlər çıxarılır. Boş token (`black,,white`), təkrarlanan query açarı (`color=black&color=white`), `color[]` və MongoDB operator formatı qəbul edilmir. Slug-lar kiçik hərfə, ölçülər böyük hərfə normallaşdırılır. Qiymətdə `1e2`, mənfi rəqəm, 2-dən çox onluq rəqəm qəbul olunmur. Boolean üçün yalnız `true` və `false` göndərin. Boş control-u URL-dən çıxarın.

```http
GET /api/products?category=pants
GET /api/products?collection=new-in
GET /api/products?color=black
GET /api/products?size=M
GET /api/products?minPrice=50&maxPrice=200
GET /api/products?onSale=true
GET /api/products?inStock=true
GET /api/products?search=linen
GET /api/products?category=pants&color=black,white&size=M,L
```

```javascript
import api from "./api";
const response = await api.get("/products", {
  params: {
    category: "pants",
    color: ["black", "white"].join(","),
    size: "M,L",
    minPrice: 50,
    maxPrice: 200,
    page: 1,
    limit: 12,
  },
});
console.log(response.data.data);
```

React state-də seçilmiş rəngləri array kimi saxlamaq olar. API-yə göndərərkən `.join(",")` edin. Filter, sort və ya limit dəyişəndə `page=1` qoyun. Tam state və sorğu nümunəsi [React bölməsindədir](#react).

<a id="facets"></a>

## 13. Dynamic Filter Options API

### `GET /api/products/filters`

**Təyinatı:** Rəng, ölçü, taxonomy, gün, cari qiymət aralığı, stok və endirim seçimlərini real public məhsullardan çıxarır.

**Request URL:** `http://localhost:5000/api/products/filters?scopeCategory=pants`

**Parameters və Headers:** Products ilə eyni Query Parameters qəbul edir. `page`, `limit`, `sort` yoxlanılır, lakin nəticəyə təsir etmir; seçimlər bütün uyğun məhsullardan hesablanır. Standartda scope/filter yoxdur. Body və token yoxdur.

**Axios nümunəsi:**

```javascript
import api from "./api";
const response = await api.get("/products/filters?scopeCategory=pants");
console.log(response.data);
```

**Fetch API nümunəsi:**

```javascript
const response = await fetch(
  "http://localhost:5000/api/products/filters?scopeCategory=pants",
);
const result = await response.json();
if (!response.ok) throw new Error(result.message || "Sorğu alınmadı");
console.log(result);
```

**Response nümunəsi:**

```json
{
  "success": true,
  "data": {
    "colors": [
      {
        "name": "Navy",
        "slug": "navy",
        "hex": "#142D4E",
        "count": 1,
        "selected": false,
        "inconsistentMetadata": false
      }
    ],
    "sizes": [
      {
        "name": "S",
        "count": 1,
        "selected": false
      },
      {
        "name": "M",
        "count": 1,
        "selected": false
      },
      {
        "name": "L",
        "count": 1,
        "selected": false
      }
    ],
    "categories": [
      {
        "_id": "507f1f77bcf86cd799439010",
        "name": "Pants",
        "slug": "pants",
        "count": 1,
        "selected": false
      }
    ],
    "collections": [
      {
        "_id": "507f1f77bcf86cd799439020",
        "name": "New In",
        "slug": "new-in",
        "count": 1,
        "selected": false
      }
    ],
    "days": [],
    "priceRange": {
      "min": 128,
      "max": 128
    },
    "availability": {
      "inStock": 1,
      "outOfStock": 0
    },
    "discounts": {
      "onSale": 1,
      "regularPrice": 0
    },
    "total": 1,
    "warnings": []
  }
}
```

**Response izahı:** `response.data.data.colors` swatch array-idir. `count` həmin seçimlə uyğun Product sayıdır. `total` bütün aktiv filter-ləri tətbiq edir. Bu Response-da Pagination yoxdur.

**Frontend-də istifadə sahəsi:** Product Listing, Category/Collection Page, axtarış və filter paneli.

**Mümkün xətalar:** 400 yanlış query; 503 baza və ya query timeout-u. Heç nə uyğun gəlmirsə boş seçimlər, sıfır saylar və min/max null ola bilər.

### Facet saylarını sadə dillə anlayaq

`category=pants&color=black&size=M` sorğusunda rəng seçimləri hesablanarkən category + size saxlanır, yalnız color seçimi müvəqqəti çıxarılır. Beləliklə White rəngi də görünə bilər. Ölçülər üçün size çıxarılır, category + color saxlanır. Category, collection və day də öz seçimini çıxarır. `priceRange` həm minPrice, həm maxPrice-ı çıxarır; availability öz inStock seçimini, discounts öz onSale seçimini çıxarır. Digər filter-lər və search qüvvədə qalır.

Bu səbəbdən facet saylarını toplamaq həmişə `total` vermir. Bir məhsul birdən çox ölçü/kolleksiyaya aid ola bilər, amma eyni seçim daxilində bir dəfə sayılır. Saylar rəng qruplarını və ya Bundle entity-lərini deyil, Product sənədlərini göstərir.

Kateqoriya səhifəsində `scopeCategory=pants`, kolleksiya səhifəsində `scopeCollection=new-in` dəyərini həm products, həm filters sorğusuna verin. Bunlar sabit səhifə sərhədidir və öz facet-i hesablananda belə çıxarılmır. Modiweek üçün əlavə `scopeDay=monday` istifadə edilə bilər.

### Boş seçimlər və metadata

Seçilmiş rəng artıq uyğun məhsula malik deyilsə `count: 0`, `selected: true` ilə qaytarılır ki, istifadəçi onu silə bilsin. Belə rəngin real HEX-i bilinmirsə `hex: null` olur. Naməlum seçilmiş category/collection üçün `_id: null` ola bilər. Qiymət nəticəsi yoxdursa `priceRange` `{ "min": null, "max": null }` olur. Bunları sıfır qiymət kimi yozmayın.

Yeni rəng public məhsulda istifadə ediləndə avtomatik görünür; istifadə olunmayanda seçili deyilsə siyahıdan çıxır. Ölçülər bazadan gəlir, əvvəlcədən XS/S/M siyahısı yazmayın. Eyni normallaşdırılmış rəng slug-ında fərqli ad/HEX varsa `inconsistentMetadata: true` və `warnings` daxilində `COLOR_METADATA_CONFLICT` verilə bilər. Uyğun məhsullar içində ən köhnə ObjectId display metadata-sını müəyyən edir. Frontend məlumatı bazada "düzəltməyə" cəhd etməməlidir.

```jsx
import { useState } from "react";

export function ColorOptions({ options, onChange }) {
  const [selected, setSelected] = useState([]);
  function toggle(slug) {
    const next = selected.includes(slug)
      ? selected.filter((s) => s !== slug)
      : [...selected, slug];
    setSelected(next);
    onChange(next.join(","));
  }
  return (
    <fieldset>
      <legend>Rəng</legend>
      {options.map((color) => (
        <label key={color.slug}>
          <input
            type="checkbox"
            checked={selected.includes(color.slug)}
            onChange={() => toggle(color.slug)}
          />
          <span
            aria-hidden="true"
            style={{
              display: "inline-block",
              width: 16,
              height: 16,
              background: color.hex || "#808080",
            }}
          />
          {color.name} ({color.count})
        </label>
      ))}
    </fieldset>
  );
}
```

<a id="sorting"></a>

## 14. Product Sorting

| sort dəyəri  | Mənası                                      |
| ------------ | ------------------------------------------- |
| `price_asc`  | Cari satış qiyməti: ucuzdan bahaya          |
| `price_desc` | Cari satış qiyməti: bahadan ucuza           |
| `newest`     | Yaradılma tarixi: yenidən köhnəyə; standart |
| `oldest`     | Yaradılma tarixi: köhnədən yeniyə           |
| `name_asc`   | Ad: A-dan Z-yə                              |
| `name_desc`  | Ad: Z-dən A-ya                              |

Eyni qiymət/ad/tarix olduqda MongoDB ObjectId sabit ikinci sıralamadır. Sort Pagination-dan əvvəl tətbiq olunur. Qiymət sort-u `price` yox, **finalPrice** istifadə edir.

React control nümunəsi; parent-də `onSortChange` yeni sort-u state-ə yazıb page-i 1 etməlidir:

```jsx
export function SortSelect({ value, onSortChange }) {
  return (
    <label>
      Sıralama
      <select value={value} onChange={(e) => onSortChange(e.target.value)}>
        <option value="newest">Ən yeni</option>
        <option value="oldest">Ən köhnə</option>
        <option value="price_asc">Qiymət: artan</option>
        <option value="price_desc">Qiymət: azalan</option>
        <option value="name_asc">Ad: A–Z</option>
        <option value="name_desc">Ad: Z–A</option>
      </select>
    </label>
  );
}
```

<a id="pagination"></a>

## 15. Pagination

Pagination məhsulları səhifələrə bölür. 500 məhsulu bir anda göstərmək əvəzinə 12 məhsullu səhifələr həm şəbəkə, həm ekran üçün rahatdır. `page` hansı səhifə, `limit` isə neçə məhsul istədiyinizdir. Total yalnız hazırkı filter-lərə uyğun məhsulların sayıdır.

`skip = (page - 1) * limit`; `totalPages = Math.ceil(total / limit)`. Məsələn 95 uyğun məhsul və limit 12 olduqda 8 səhifə var.

```http
GET /api/products?page=1&limit=12
GET /api/products?page=2&limit=12
```

```json
{
  "success": true,
  "data": [],
  "pagination": {
    "page": 1,
    "limit": 12,
    "total": 0,
    "totalPages": 0,
    "hasNextPage": false,
    "hasPrevPage": false
  }
}
```

| Sahə          | Mənası                                              |
| ------------- | --------------------------------------------------- |
| `page`        | Sorğuda istənən səhifə                              |
| `limit`       | Səhifə ölçüsü                                       |
| `total`       | Bütün uyğun məhsulların sayı                        |
| `totalPages`  | Uyğun nəticələr üçün səhifə sayı; nəticə yoxdursa 0 |
| `hasNextPage` | Cari səhifədən sonra səhifə varmı?                  |
| `hasPrevPage` | İstənən page > 1-dirmi?                             |

Son səhifədən kənar düzgün page boş array və həqiqi total qaytarır; belə sorğuda `hasPrevPage` page > 1 olduğuna görə true ola bilər. Bundle siyahısında yalnız ilk dörd sahə var; orada next üçün `page < totalPages`, previous üçün `page > 1` hesablayın.

Filter dəyişəndə köhnə page=8-də qalmaq yeni nəticə cəmi iki səhifədirsə boş ekran yaradar. Buna görə filter, search, sort və limit dəyişəndə page=1 edin. [23-cü bölmədə](#react) products/page/totalPages/loading/error state-ləri, previous/next və nömrəli düymələr daxil tam nümunə var.

<a id="discounts"></a>

## 16. Product Discount System

| Sahə                 | Mənası                                        | Nümunə |
| -------------------- | --------------------------------------------- | ------ |
| `price`              | İlkin, endirimsiz vahid qiymət                | 160    |
| `discountEnabled`    | Endirim aktivdir                              | true   |
| `discountPercentage` | Faiz                                          | 20     |
| `discountAmount`     | Bir vahiddə qənaət                            | 32     |
| `discountedPrice`    | Aktiv endirimli qiymət; inactive olduqda null | 128    |
| `finalPrice`         | Hazırkı real satış qiyməti                    | 128    |

Aktiv faiz 0-dan böyük və 100-dən çox deyil. 100% endirimdə finalPrice=0 etibarlıdır. Endirim söndürüldükdə və ya legacy məhsulda sahələr olmadıqda satış qiyməti ilkin qiymətə bərabərdir. Backend vahid qiymətini etibarlı sent yuvarlaqlaşdırması ilə hesablayır; frontend checkout üçün ayrıca "əsas qiymət" yaratmamalıdır. Bundle endirimi yalnız bundle-ın ayrıca ilkin qiymətinə tətbiq olunur.

```jsx
export function Price({ item }) {
  const sale = item.discountEnabled && item.discountedPrice !== null;
  const format = (value) =>
    new Intl.NumberFormat("en-US", {
      style: "currency",
      currency: item.currency || "USD",
    }).format(value);
  return (
    <p>
      <strong>{format(item.finalPrice)}</strong>
      {sale && (
        <>
          {" "}
          <del>{format(item.price)}</del>{" "}
          <span>-{item.discountPercentage}%</span>
        </>
      )}
    </p>
  );
}
```

`item.discountedPrice && ...` yazmaq sıfır qiyməti gizlədə bilər. `Price` həm Product, həm Bundle Response-u ilə işləyir. Məbləğlər Response-da number-dır; `.toFixed(2)` və ya Intl yalnız göstərilişi formatlayır.

<a id="images"></a>

## 17. Product Images

Backend `/images/filename.ext` tipli nisbi yollar verir. Şəkli göstərmək üçün brauzer `img.src` ünvanına özü GET Request edir; ayrıca Axios lazım deyil. Vite dev proxy yoxdursa şəkil ünvanını backend origin-i ilə birləşdirin. `src/imageUrl.js`:

```javascript
export function imageUrl(path) {
  if (
    typeof path !== "string" ||
    !/^\/images\/[a-z0-9-]+\.(svg|webp|png|jpg|jpeg)$/.test(path)
  )
    return null;
  return new URL(
    path,
    import.meta.env.VITE_IMAGE_URL || "http://localhost:5000",
  ).href;
}
```

```jsx
import { useState } from "react";
import { imageUrl } from "./imageUrl";

export function SafeImage({ path, alt }) {
  const [failedPath, setFailedPath] = useState(null);
  const src = imageUrl(path);
  return src && failedPath !== path ? (
    <img src={src} alt={alt} onError={() => setFailedPath(path)} />
  ) : (
    <span role="img" aria-label={alt || "Şəkil yoxdur"}>
      Şəkil yoxdur
    </span>
  );
}
```

İstifadə nümunələri:

```jsx
import { SafeImage } from "./SafeImage";
export function ImageExamples({ product, category, collection, bundle }) {
  return (
    <>
      <SafeImage path={product.images[0]} alt={product.name} />
      <div>
        {product.images.map((path, i) => (
          <SafeImage
            key={path + i}
            path={path}
            alt={`${product.name}, şəkil ${i + 1}`}
          />
        ))}
      </div>
      <SafeImage path={category.image} alt={category.name} />
      <SafeImage path={collection.image} alt={collection.name} />
      <SafeImage
        path={collection.headerImage}
        alt={`${collection.name} başlıq şəkli`}
      />
      <SafeImage path={bundle.images[0]} alt={bundle.name} />
    </>
  );
}
```

### `GET /images/:filename`

**Təyinatı:** public şəkil faylını oxumaq. **Request URL:** `http://localhost:5000/images/linen-wrap-top-front.svg`. **Parameters və Headers:** filename tələb olunur; real `images`/taxonomy metadata-sından götürülür. Body və token yoxdur.

**Axios nümunəsi:** yalnız faylı ayrıca oxumaq/endirmək tələb olunanda; adi göstəriliş üçün yuxarıdakı `img` istifadə edilir:

```javascript
import axios from "axios";
const response = await axios.get(
  "http://localhost:5000/images/linen-wrap-top-front.svg",
  { responseType: "blob" },
);
const imageBlob = response.data;
```

**Fetch API nümunəsi:**

```javascript
const response = await fetch(
  "http://localhost:5000/images/linen-wrap-top-front.svg",
);
if (!response.ok) throw new Error("Şəkil tapılmadı");
const imageBlob = await response.blob();
```

**Response nümunəsi:** JSON deyil, 200 və uyğun `Content-Type` ilə fayl baytlarıdır. SVG nümunəsində `image/svg+xml`, PNG-də `image/png` gözlənilir.

**Response izahı:** Axios-da blob `response.data`, Fetch-də `response.blob()` nəticəsidir; brauzer `img` vasitəsilə bunu özü göstərir. **Frontend-də istifadə sahəsi:** bütün kart və qalereyalar. **Mümkün xətalar:** fayl yoxdursa 404; səhv URL frontend-in öz 404 səhifəsini də qaytara bilər. SafeImage fallback-ı sonsuz onError dövrü yaratmır.

<a id="videos"></a>

### Video fayllarının backend-dən əldə edilməsi

Backend MP4 videolarını ayrıca `videos` array-ində qaytarır. `images` və `productImages` şəkillər üçündür və video ilə əvəz olunmur. Məhsulun videosu yoxdursa `videos: []` gəlir. Siyahı, Product Details, əlaqəli rəng məhsulları və bundle daxilindəki məhsul xülasələri bu məlumatı təqdim edir. Hər rəng öz müstəqil videosuna malik ola bilər; başqa rəngin ID-sinə keçəndə onun videosunu istifadə edin.

Product Details Response nümunəsi — qısaldılmış:

```json
{
  "success": true,
  "data": {
    "_id": "507f1f77bcf86cd799439011",
    "name": "Wide Leg Pants - Navy",
    "price": 160,
    "finalPrice": 128,
    "images": ["/images/linen-wrap-top-front.svg"],
    "videos": ["/videos/upload-demo-00000000-0000-0000-0000-000000000001.mp4"]
  }
}
```

URL nümunəsi: `http://localhost:5000/videos/upload-demo-00000000-0000-0000-0000-000000000001.mp4`. Bu, formatı göstərən nümunədir; real fayl yolunu Product Response-dan və ya adminin yayımladığı Media Library qeydindən götürün. `/api/videos` ünvanı yoxdur. Private video public URL-dən açılmır; onun admin preview ünvanını tələbə frontend-inə yerləşdirməyin.

#### Ünvanı hazırlamaq

Mövcud `VITE_IMAGE_URL=http://localhost:5000` konfiqurasiyası video üçün də server origin-i kimi istifadə oluna bilər. İstəsəniz geriyə uyğun `VITE_MEDIA_URL=http://localhost:5000` üstünlük təşkil edən ayrıca dəyişən əlavə edin. Buraya backend secret-i yazılmır. Vite `.env` dəyişəndə dev server-i yenidən başladın.

`videoUrl.js`:

```javascript
export function videoUrl(path) {
  if (typeof path !== "string" || !path) return null;
  try {
    const origin = new URL(
      import.meta.env.VITE_MEDIA_URL ||
        import.meta.env.VITE_IMAGE_URL ||
        "http://localhost:5000",
    );
    const url = new URL(path, origin);
    if (
      url.origin !== origin.origin ||
      !/^\/videos\/upload-[a-z0-9-]+\.mp4$/.test(url.pathname)
    )
      return null;
    return url.href;
  } catch {
    return null;
  }
}
```

#### Məhsul videolarını dinamik göstərmək

```jsx
import { useState } from "react";
import { videoUrl } from "./videoUrl";

function VideoPlayer({ path }) {
  const [failed, setFailed] = useState(false);
  const src = videoUrl(path);
  if (!src || failed) return <p>Video hazırda əlçatan deyil.</p>;
  return (
    <video
      src={src}
      controls
      playsInline
      preload="metadata"
      onError={() => setFailed(true)}
    >
      Brauzeriniz video elementini dəstəkləmir.
    </video>
  );
}
export function ProductVideos({ product }) {
  const videos = product.videos || [];
  if (!videos.length) return null;
  return (
    <section>
      <h2>Məhsul videoları</h2>
      {videos.map((path) => (
        <VideoPlayer key={path} path={path} />
      ))}
    </section>
  );
}
```

Product Details komponentində məhsul yüklənəndən sonra `<ProductVideos product={product} />` istifadə edin. Məsələn `api.get("/products/" + productId)` Response-unda array `response.data.data.videos`-dur. Collection, Category, Bundle və nested Modiweek item-larında da ayrıca `videos` array-i təyin oluna bilər; şəkil sahələri əvvəlki kimi qalır.

#### Home Page hero videosu

Media Library-dən yayımlanmış standalone videonun public URL-ni köçürüb frontend konfiqurasiyasına/prop-a verin. Public media siyahısı və ayrıca homepage CMS endpoint-i yoxdur; tələbə tətbiqi admin API-yə daxil olmamalıdır.

```jsx
import { videoUrl } from "./videoUrl";

export function HeroVideo({ path }) {
  const src = videoUrl(path);
  if (!src) return <p>Yeni kolleksiyamızı kəşf edin.</p>;
  return (
    <video
      src={src}
      autoPlay
      muted
      loop
      playsInline
      preload="metadata"
      aria-label="Yeni kolleksiyanın təqdimatı"
    />
  );
}
```

| Video atributu       | Sadə izahı                                                       |
| -------------------- | ---------------------------------------------------------------- |
| `controls`           | Play, pause, səs və seek düymələrini göstərir                    |
| `autoPlay`           | Avtomatik başlamağı istəyir; brauzer icazəsi yenə tətbiq olunur  |
| `muted`              | Səsi söndürür; autoplay üçün adətən lazımdır                     |
| `loop`               | Bitəndən sonra təkrar oynadır                                    |
| `playsInline`        | Mobil cihazlarda səhifə içində oynatmağı istəyir                 |
| `preload="metadata"` | Brauzerə əvvəlcə əsas media metadata-sını yükləməyi tövsiyə edir |

Adi göstəriliş üçün video faylını Axios ilə blob kimi bütöv endirməyin. Brauzer `src` vasitəsilə özü sorğu göndərir. Backend `Content-Type: video/mp4`, HEAD və single-byte Range sorğularını dəstəkləyir; seek üçün HTTP **206**, yanlış/uyğunsuz range üçün **416**, private və ya olmayan fayl üçün **404** olur. Nümunə diaqnostika: `Range: bytes=0-1023`. Bu header-i adi video göstərmək üçün özünüz qurmağa ehtiyac yoxdur.

Dəstəklənən upload forması H.264 video və ixtiyari AAC-LC səsidir. Digər MP4 codec-ləri, məsələn HEVC və ya qeyri-AAC səs qəbul olunmur; MP4 uzantısı təkbaşına codec zəmanəti deyil. Brauzer dəstəyi profil/cihazdan asılıdır. H.264 və AAC-LC ilə ixrac edilmiş MP4 istifadə edin. Server transcoding və FFmpeg işlətmir.

Upload yalnız admin üçündür: Media Library → MP4 → Publish. Standalone upload standartda private-dir. Maksimum standart ölçü **50 MB/fayl**, bir sorğuda maksimum 4 video; backend məsulu `MAX_VIDEO_SIZE_MB` ilə limiti dəyişə bilər. Məhsuldan video çıxarmaq faylı silmir. İstinad olunan videonu Media Library-dən silmək və ya unpublish etmək bloklanır. Tələbə yalnız yayımlanmış URL-ni istifadə edir.

<a id="authentication"></a>

## 18. Authentication API

Müştəri Authentication Bearer JWT ilədir. Token register/login cavabında gəlir. JWT serverin imzaladığı giriş nişanıdır; frontend onu yaratmır və gizli JWT_SECRET-i bilmir. Standart müddət 7 gündür, server konfiqurasiyası bunu dəyişə bilər. Admin cookie sessiyası bu endpoint-ləri əvəz etmir.

### `POST /api/auth/register`

**Təyinatı:** Yeni customer hesabı yaradır və JWT ilə təhlükəsiz user məlumatını verir.

**Request URL:** `http://localhost:5000/api/auth/register`

**Parameters və Headers:** JSON Body tələb olunur: `name` string 2–80 simvol; `email` düzgün string, max 254, trim/lowercase edilir; `password` ən az 8 simvol, ən çox 72 UTF-8 byte. `Content-Type: application/json`; token tələb olunmur. Body-yə role, confirmPassword və başqa sahə əlavə etməyin.

**Axios nümunəsi:**

```javascript
import api from "./api";
const body = {
  name: "Aysel Məmmədova",
  email: "aysel@example.com",
  password: "ExamplePass123!",
};
const response = await api.post("/auth/register", body);
console.log(response.data);
```

**Fetch API nümunəsi:**

```javascript
const body = {
  name: "Aysel Məmmədova",
  email: "aysel@example.com",
  password: "ExamplePass123!",
};
const response = await fetch("http://localhost:5000/api/auth/register", {
  method: "POST",
  headers: { "Content-Type": "application/json" },
  body: JSON.stringify(body),
});
const result = await response.json();
if (!response.ok) throw new Error(result.message || "Sorğu alınmadı");
console.log(result);
```

**Response nümunəsi:**

```json
{
  "success": true,
  "data": {
    "token": "YOUR_JWT_TOKEN",
    "user": {
      "id": "507f1f77bcf86cd799439099",
      "name": "Aysel Məmmədova",
      "email": "aysel@example.com",
      "createdAt": "2026-12-03T09:00:00.000Z",
      "updatedAt": "2026-12-03T09:00:00.000Z"
    }
  }
}
```

**Response izahı:** 201 status gəlir. Token `response.data.data.token`, user `response.data.data.user`-dir. Müştəri user identifikatoru `id` adlanır; Product `_id` ilə qarışdırmayın. passwordHash və admin məlumatı qaytarılmır.

**Frontend-də istifadə sahəsi:** Register Page.

**Mümkün xətalar:** 400 validation; 409 email artıq qeydiyyatdadır; 429 rate limit; 503 baza problemi.

### `POST /api/auth/login`

**Təyinatı:** Mövcud hesabın email/parolunu yoxlayır və token verir.

**Request URL:** `http://localhost:5000/api/auth/login`

**Parameters və Headers:** JSON Body tələb olunur: `email` düzgün string, max 254; `password` boş olmayan string, max 72 UTF-8 byte. Register-də minimum 8 olduğu halda login validator-u minimum 1 qəbul edir. Content-Type JSON, əvvəlki token tələb olunmur.

**Axios nümunəsi:**

```javascript
import api from "./api";
const body = {
  email: "aysel@example.com",
  password: "ExamplePass123!",
};
const response = await api.post("/auth/login", body);
console.log(response.data);
```

**Fetch API nümunəsi:**

```javascript
const body = {
  email: "aysel@example.com",
  password: "ExamplePass123!",
};
const response = await fetch("http://localhost:5000/api/auth/login", {
  method: "POST",
  headers: { "Content-Type": "application/json" },
  body: JSON.stringify(body),
});
const result = await response.json();
if (!response.ok) throw new Error(result.message || "Sorğu alınmadı");
console.log(result);
```

**Response nümunəsi:**

```json
{
  "success": true,
  "data": {
    "token": "YOUR_JWT_TOKEN",
    "user": {
      "id": "507f1f77bcf86cd799439099",
      "name": "Aysel Məmmədova",
      "email": "aysel@example.com",
      "createdAt": "2026-12-03T09:00:00.000Z",
      "updatedAt": "2026-12-03T09:00:00.000Z"
    }
  }
}
```

**Response izahı:** 200 status. Token və user register ilə eyni yerdədir; `data.user.id` müştərinin identifikatorudur. `role` safe customer Response-da yoxdur.

**Frontend-də istifadə sahəsi:** Login Page və sessiya state-i.

**Mümkün xətalar:** 400 yanlış Body; 401 yanlış email/parol və ya inactive hesab; 429 rate limit; 503 baza problemi.

Register və login eyni IP üçün **15 dəqiqədə cəmi 30 cəhd** limitini paylaşır. Şifrə UTF-8 byte limiti olduğundan Azərbaycan simvolları bir simvoldan çox byte tuta bilər. Tokeni/parolu console-a, URL-ə və ya Git-ə yazmayın. Aşağıdakı React nümunəsi tokeni yaddaşda saxlayır; səhifə yenilənəndə yenidən giriş tələb oluna bilər.

Müştəri üçün logout endpoint-i yoxdur. Lokal logout token/user state-ni təmizləməkdir; serverdə tokeni ləğv etdiyini iddia etməyin. Token müddəti bitdikdə, hesab deaktiv olduqda və ya serverdə hesab sessiyası ləğv olunduqda protected sorğu 401 qaytarır. Refresh-token endpoint-i yoxdur.

<a id="protected"></a>

## 19. Protected API sorğuları

### `GET /api/auth/me`

**Təyinatı:** Tokenin aid olduğu cari istifadəçini qaytarır.

**Request URL:** `http://localhost:5000/api/auth/me`

**Parameters və Headers:** Tələb olunan Header: `Authorization: Bearer YOUR_TOKEN`. Path, Query və Body yoxdur.

**Axios nümunəsi:**

```javascript
import api from "./api";
const token = "YOUR_LOGIN_TOKEN";
const response = await api.get("/auth/me", {
  headers: { Authorization: `Bearer ${token}` },
});
console.log(response.data);
```

**Fetch API nümunəsi:**

```javascript
const token = "YOUR_LOGIN_TOKEN";
const response = await fetch("http://localhost:5000/api/auth/me", {
  headers: { Authorization: `Bearer ${token}` },
});
const result = await response.json();
if (!response.ok) throw new Error(result.message || "Sorğu alınmadı");
console.log(result);
```

**Response nümunəsi:**

```json
{
  "success": true,
  "data": {
    "id": "507f1f77bcf86cd799439099",
    "name": "Aysel Məmmədova",
    "email": "aysel@example.com",
    "createdAt": "2026-12-03T09:00:00.000Z",
    "updatedAt": "2026-12-03T09:00:00.000Z"
  }
}
```

**Response izahı:** Burada user birbaşa `response.data.data`-dır; login-dəki kimi `data.user` deyil. Token yenidən qaytarılmır.

**Frontend-də istifadə sahəsi:** Profil görünüşü, müştərinin giriş vəziyyətinin yoxlanması.

**Mümkün xətalar:** 401 token yoxdur, yanlışdır, bitib və ya hesab əlçatan deyil; 503 baza problemi.

Protected olan əsas müştəri əməliyyatları `/auth/me` və `/payment/checkout`-dur. Bir sorğu üçün token belə verilir:

```javascript
import api from "./api";
export async function getCurrentUser(token) {
  const response = await api.get("/auth/me", {
    headers: { Authorization: `Bearer ${token}` },
  });
  return response.data.data;
}
```

401 zamanı müştəri sessiyasını təmizləyib Login səhifəsini göstərin. 403 CORS problemini "parol yanlışdır" kimi göstərməyin. Admin cookie üçün işlədilən `withCredentials`/CSRF parametrləri müştəri Bearer tokeninin yerinə keçmir.

<a id="payment"></a>

## 20. Payment API

**Həqiqi pul tutulmur.** Payment `demo` simulyasiyasıdır. Bununla belə yeni typed rejim real stok və receipt qeydləri yaza bilər. Mövcud Atlas-da təsadüfi sınaq ödənişləri göndərməyin. İki Request formatını qarışdırmayın.

### `POST /api/payment/checkout`

**Təyinatı:** Müştərinin məhsul/bundle səbəti üçün serverdə qiymət və stok yoxlaması ilə demo nəticə yaradır.

**Request URL:** `http://localhost:5000/api/payment/checkout`

**Parameters və Headers:** Authorization Bearer və Content-Type JSON tələb olunur. `paymentMethod`: məcburi `demo`; `items`: 1–100 elementli array. Typed rejimdə `idempotencyKey`: 16–100 ingilis hərfi/rəqəm/defis. Hər item üçün `type` product/bundle, uyğun `productId`/`bundleId` MongoDB ObjectId string-i, `quantity` 1–100 integer. Product üçün ixtiyari `size` string; bundle üçün ixtiyari `sizes` productId → size object-i. Ölçü adları məhsuldakı dəyərlə uyğun olmalıdır.

**Axios nümunəsi:**

```javascript
import api from "./api";
const token = "YOUR_LOGIN_TOKEN";
const body = {
  paymentMethod: "demo",
  idempotencyKey: "student-checkout-key-123456",
  items: [
    {
      type: "product",
      productId: "507f1f77bcf86cd799439011",
      quantity: 1,
      size: "M",
    },
    {
      type: "bundle",
      bundleId: "607f1f77bcf86cd799439011",
      quantity: 1,
      sizes: {
        "507f1f77bcf86cd799439011": "M",
        "507f1f77bcf86cd799439012": "L",
      },
    },
  ],
};
const response = await api.post("/payment/checkout", body, {
  headers: { Authorization: `Bearer ${token}` },
});
console.log(response.data);
```

**Fetch API nümunəsi:**

```javascript
const token = "YOUR_LOGIN_TOKEN";
const body = {
  paymentMethod: "demo",
  idempotencyKey: "student-checkout-key-123456",
  items: [
    {
      type: "product",
      productId: "507f1f77bcf86cd799439011",
      quantity: 1,
      size: "M",
    },
    {
      type: "bundle",
      bundleId: "607f1f77bcf86cd799439011",
      quantity: 1,
      sizes: {
        "507f1f77bcf86cd799439011": "M",
        "507f1f77bcf86cd799439012": "L",
      },
    },
  ],
};
const response = await fetch("http://localhost:5000/api/payment/checkout", {
  method: "POST",
  headers: {
    "Content-Type": "application/json",
    Authorization: `Bearer ${token}`,
  },
  body: JSON.stringify(body),
});
const result = await response.json();
if (!response.ok) throw new Error(result.message || "Sorğu alınmadı");
console.log(result);
```

**Response nümunəsi:**

```json
{
  "success": true,
  "paymentId": "DEMO-550e8400-e29b-41d4-a716-446655440000",
  "status": "success",
  "total": 304,
  "currency": "USD",
  "message": "Demo payment completed successfully"
}
```

**Response izahı:** Bu endpoint istisnadır: paymentId/status/total/currency kökdədir, `data` içində deyil. Nümunə total=128 + 176=304 USD-dir; real total cari baza qiymətlərinə görə dəyişir.

**Frontend-də istifadə sahəsi:** Shopping Cart və Checkout.

**Mümkün xətalar:** 400 Body, ölçü və ya idempotency formatı yanlışdır; 401 token problemi; 409 stok, inactive bundle və ya eyni key ilə fərqli sorğu; 503 indeks/replica set/baza hazırlığı yoxdur.

### 20.1. Yeni typed checkout

Məhsullar və bundle-lar bazadan yenidən oxunur. Frontend-in qiyməti, endirim məbləği, total, kart nömrəsi və CVV qəbul edilmir. Product qiyməti finalPrice-dır; Bundle üçün bundle-ın öz finalPrice-ı tətbiq edilir. Fərdi məhsul və bundle eyni Product-u tələb edirsə tələblər toplanır. Bütün yoxlama, stok azalması və uğurlu receipt transaction daxilindədir; çatışmazlıq varsa qismən stok tutulmur. Stok sıfıra çatanda inStock false olur.

Eyni istifadəçi, eyni idempotencyKey və eyni Body ilə təkrar sorğu eyni paymentId/nəticəni verir, yenidən stok azaltmır. Network nəticəsi qeyri-müəyyəndirsə key-ni **dəyişməyin**. Yeni alış üçün yeni key yaradılır. Eyni key ilə dəyişmiş Body 409 verir. Alış anındakı məlumat receipt-də saxlanır; hazırda receipt/sifariş siyahısını oxuyan customer endpoint-i yoxdur.

Typed product-only sorğusu da Bundle/CheckoutReceipt indekslərini tələb edir. 503 "Bundle storage indexes are not installed" mesajı frontend kodunun səhvi deyil; backend məsuluna bildirin. Mövcud ölçülər üçün ayrı inventory yoxdur, yalnız təklif edilən ölçü etiketi yoxlanılır.

### 20.2. Köhnə untyped demo formatı

Geriyə uyğun format yalnız productId/quantity ilə işləyir; type və key yoxdur. MongoDB `_id` və saxlanmış MOD alias-ı qəbul edilir. Hər product üçün təkrar sətirlər birləşdiriləndən sonra maksimum 100 ədəd ola bilər. Bu rejim cari qiyməti və stoku yoxlayır, lakin **stok azaltmır və receipt yazmır**:

```json
{
  "paymentMethod": "demo",
  "items": [
    {
      "productId": "507f1f77bcf86cd799439011",
      "quantity": 2
    }
  ]
}
```

Nümunədə hər vahid 128 olduqda total 256 olar. Uğurlu Response eyni kök strukturundadır. Bu formatda `size`, `bundleId`, `type`, frontend qiymətləri kimi əlavə sahələr göndərməyin. Mövcud olmayan məhsul 404, qeyri-kafi stok 409 ola bilər. Typed bundle sorğusunda mövcud olmayan/inactive bundle isə 409 olur.

<a id="errors"></a>

## 21. HTTP Status Codes və Error Handling

| Status Code | Mənası                                                     | Frontend-də nə etmək lazımdır                           |
| ----------- | ---------------------------------------------------------- | ------------------------------------------------------- |
| 200         | Uğurlu oxuma/login/demo checkout                           | Doğru Response sahəsini göstərin                        |
| 201         | Customer qeydiyyatı yaradıldı                              | Token/user state-ni yeniləyin                           |
| 301         | Məsələn docs ünvanında slash yönləndirməsi                 | Brauzer yönləndirməni izləyir                           |
| 304         | Statik fayl cache-də dəyişməyib                            | Normal brauzer cache davranışıdır                       |
| 400         | Request validation xətası                                  | Backend mesajını göstərin, input-u düzəldin             |
| 401         | Müştəri Authentication problemi                            | Sessiyanı təmizləyin, giriş istəyin                     |
| 403         | Məsələn qəbul edilməyən origin                             | CLIENT_URL/ünvan uyğunluğunu yoxlayın                   |
| 404         | Məhsul/taxonomy/bundle/fayl yoxdur                         | Not Found və geri keçid göstərin                        |
| 409         | Email, stok və ya checkout key münaqişəsi                  | İstifadəçiyə vəziyyəti izah edin                        |
| 413         | JSON Body 256 KB-dan böyükdür                              | Sorğunu kiçildin                                        |
| 429         | Login/register limiti keçilib                              | Gözləmə mesajı verin, avtomatik təkrar dövrü yaratmayın |
| 500         | Gözlənilməz server xətası                                  | Ümumi xəta və yenidən cəhd seçimi                       |
| 503         | Baza, timeout, indeks və ya transaction hazırlığı problemi | Məsul şəxsə bildirin; təkrar üçün uyğun gözləmə         |

Tipik JSON xəta cavabı:

```json
{
  "success": false,
  "message": "minPrice must not exceed maxPrice",
  "code": "REQUEST_FAILED",
  "requestId": "550e8400-e29b-41d4-a716-446655440000"
}
```

`requestId` problemi backend məsuluna bildirmək üçündür; secret deyil. Bəzi hazır middleware cavabları, məsələn auth rate limit, yalnız success/message qaytara bilər. Hər xətada code/requestId olacağını düşünməyin. Standart 503 cavabında `Retry-After: 3` ola bilər. Brauzerdə CORS və ya şəbəkə xətası zamanı Axios `error.response` ümumiyyətlə olmaya bilər.

```javascript
import axios from "axios";
export function apiError(error) {
  if (axios.isCancel(error)) return "";
  if (axios.isAxiosError(error)) {
    return (
      error.response?.data?.message ||
      "Serverə qoşulmaq mümkün olmadı. Ünvanı və backend-i yoxlayın."
    );
  }
  return "Gözlənilməz xəta baş verdi.";
}
```

Dörd vəziyyəti ayrı göstərin: **loading** — sorğu gedir; **success** — məlumat var; **empty** — sorğu uğurludur, amma uyğun məhsul yoxdur; **error** — sorğu alınmadı. Empty nəticəni 404 və ya "server işləmir" kimi göstərməyin.

### `GET /api/health`

**Təyinatı:** Server prosesinin cavab verdiyini yoxlayır.

**Request URL:** `http://localhost:5000/api/health`

**Parameters və Headers:** Parameters, Body və token yoxdur.

**Axios nümunəsi:**

```javascript
import api from "./api";
const response = await api.get("/health");
console.log(response.data);
```

**Fetch API nümunəsi:**

```javascript
const response = await fetch("http://localhost:5000/api/health");
const result = await response.json();
if (!response.ok) throw new Error(result.message || "Sorğu alınmadı");
console.log(result);
```

**Response nümunəsi:**

```json
{
  "success": true,
  "data": {
    "status": "ok"
  }
}
```

**Response izahı:** `data.status` ok-dur; bu, bazanın işlədiyini təsdiqləmir.

**Frontend-də istifadə sahəsi:** Lokal diaqnostika; mağaza məhsullarını bununla yükləməyin.

**Mümkün xətalar:** Proses dayanıbsa HTTP Response olmaya bilər; brauzer origin-i uyğunsuzdursa CORS xətası mümkündür.

### `GET /api/ready`

**Təyinatı:** Baza bağlantısına real hazırlıq yoxlaması edir.

**Request URL:** `http://localhost:5000/api/ready`

**Parameters və Headers:** Parameters, Body və token yoxdur.

**Axios nümunəsi:**

```javascript
import api from "./api";
const response = await api.get("/ready");
console.log(response.data);
```

**Fetch API nümunəsi:**

```javascript
const response = await fetch("http://localhost:5000/api/ready");
const result = await response.json();
if (!response.ok) throw new Error(result.message || "Sorğu alınmadı");
console.log(result);
```

**Response nümunəsi:**

```json
{
  "success": true,
  "data": {
    "status": "ready",
    "database": "connected"
  }
}
```

**Response izahı:** `data.status` ready, `data.database` connected olur.

**Frontend-də istifadə sahəsi:** Backend məsulunun bağlantı diaqnostikası.

**Mümkün xətalar:** 503 bazaya bağlantı əlçatan deyil; daxili bağlantı məlumatları public cavaba çıxmır.

<a id="swagger"></a>

## 22. Swagger API Documentation

Swagger ünvanı: [http://localhost:5000/api/docs/](http://localhost:5000/api/docs/).

1. Əvvəl backend-i başladın və bu səhifəni açın.
2. Məsələn `GET /api/products` seçin.
3. **Try it out** düyməsini basın.
4. Query Parameters daxil edin; məsələn color üçün `black,white`, limit üçün `12`.
5. **Execute** basın.
6. Request URL, Response Body və HTTP status-u müqayisə edin.
7. Protected endpoint üçün əvvəl `/api/auth/login` işlədin, `data.token` dəyərini götürün.
8. **Authorize** daxilində **bearerAuth** üçün yalnız tokeni yerləşdirin; UI Authorization Bearer başlığını qurur.
9. `/api/auth/me` ilə yoxlayın. Checkout-u yalnız sınaq bazasında və məsul şəxsin hazırladığı mühitdə sınayın; real kart məlumatı yazmayın.

### `GET /api/docs/`

**Təyinatı:** interaktiv sənədləşmə səhifəsini verir. **Request URL:** `http://localhost:5000/api/docs/`. **Parameters və Headers:** token və Body yoxdur. API əməliyyatlarını yoxlayarkən onların öz header/query qaydaları tətbiq olunur.

**Axios nümunəsi** — yalnız HTML cavabını diaqnostika üçün oxumaq lazım olsa; adi halda ünvanı brauzerdə açın:

```javascript
import api from "./api";
const response = await api.get("/docs/", { responseType: "text" });
const html = response.data;
```

**Fetch API nümunəsi:**

```javascript
const response = await fetch("http://localhost:5000/api/docs/");
if (!response.ok) throw new Error("Swagger açıla bilmədi");
const html = await response.text();
```

**Response nümunəsi:** JSON deyil, 200 status və `text/html` tipli Swagger UI səhifəsidir; `/api/docs` slash-lı ünvana redirect edə bilər.

**Response izahı:** Brauzer həmin HTML-in JS/CSS fayllarını da yükləyir. **Frontend-də istifadə sahəsi:** hazırlıq və sorğuları öyrənmək; mağaza state-i kimi istifadə edilmir. **Mümkün xətalar:** server dayanıbdırsa bağlantı alınmır, qəbul edilməyən origin-dən proqramatik sorğuda CORS problemi ola bilər.

### Swagger ilə faktiki kod arasında aşkar edilən fərqlər

Bu sənəddə route/controller/service davranışı əsas götürülüb; Swagger faylı dəyişdirilməyib.

| Swagger-dəki mətn/sxem                                                                          | Faktiki davranış və bu təlimatda yanaşma                                                                                                                            |
| ----------------------------------------------------------------------------------------------- | ------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| Ümumi girişdə maksimum 100 vahid/product kimi ümumi cümlə var                                   | Legacy checkout-da birləşdirilmiş product miqdarı max 100-dür; typed rejimdə hər item quantity 1–100 yoxlanır, üst-üstə düşən ümumi inventar tələbi ayrıca toplanır |
| Ümumi giriş rəngləri 50-yə qədər embedded gallery kimi izah edir                                | Yeni rənglər müstəqil Product sənədləridir; public colorVariants əlaqəli məhsullardan çıxarılır. Legacy embedded qalereya geriyə uyğunluq üçün qala bilər           |
| GET bundle detail Response nümunəsində products var, amma createdAt/updatedAt göstərilmir       | Bunlar serializer-in qaytardığı mövcud sahələrdir; nümunə tam field siyahısı kimi qəbul edilməməlidir                                                               |
| Checkout sxemində idempotencyKey ümumi required siyahısında deyil və item-lar oneOf ilə verilib | Tələb şərtidir: typed product/bundle varsa key məcburidir; legacy formatla yeni formatı qarışdırmaq runtime-da qəbul olunmur. Əməliyyat izahında bu qeyd var        |
| Login password sxemi minLength=1 göstərir, lakin byte limitini tam göstərmir                    | Runtime həm login, həm register üçün ən çox 72 UTF-8 byte yoxlayır                                                                                                  |
| Ümumi girişdə eyni qiymət izahı bir neçə dəfə təkrarlanıb                                       | Bu, mətn təkrarıdır; əlavə API imkanını bildirmir                                                                                                                   |

Yeni filter/facet və typed checkout əməliyyatlarının əsas izahları cari davranışa uyğundur. Məlumat nümunələri canlı bazadan çəkilmədiyi üçün məhsul, kolleksiya və bundle mövcudluğuna zəmanət vermir. Canlı ID-ləri uyğun siyahıdan götürün.

<a id="react"></a>

## 23. Praktiki React nümunələri

Aşağıdakı nümunələr ayrıca tədris komponentləridir, tam frontend tətbiqi deyil. `api.js`, `imageUrl.js`, `SafeImage.jsx` və `Price.jsx` əvvəlki bölmələrdə verilən helper-lərdir. Hər blokdakı komponenti göstərilən adlı ayrıca faylda saxlayın. React Router üçün öz frontend qovluğunuzda `npm install react-router-dom` istifadə edilə bilər. API-də olmayan frontend route-ları aşağıda sizin React tətbiqinizin route-larıdır; backend endpoint-i kimi qəbul etməyin.

### 23.1. Təkrar istifadə olunan GET hook-u — `useApi.js`

Bu hook async/await, loading, error, empty və köhnə sorğunun ləğvini bir yerdə saxlayır. Path null olsa sorğu göndərmir; bununla undefined ID göndərilməsinin qarşısı alınır.

```javascript
import { useEffect, useState } from "react";
import axios from "axios";
import api from "./api";

export function useApi(path, params = {}, token) {
  const [state, setState] = useState({
    data: null,
    pagination: null,
    loading: Boolean(path),
    error: "",
  });
  const paramsKey = JSON.stringify(params);
  useEffect(() => {
    if (!path) {
      setState({ data: null, pagination: null, loading: false, error: "" });
      return;
    }
    const controller = new AbortController();
    async function load() {
      setState((s) => ({ ...s, loading: true, error: "" }));
      try {
        const response = await api.get(path, {
          params: JSON.parse(paramsKey),
          signal: controller.signal,
          ...(token ? { headers: { Authorization: `Bearer ${token}` } } : {}),
        });
        if (!controller.signal.aborted)
          setState({
            data: response.data.data,
            pagination: response.data.pagination || null,
            loading: false,
            error: "",
          });
      } catch (error) {
        if (!controller.signal.aborted && !axios.isCancel(error)) {
          setState({
            data: null,
            pagination: null,
            loading: false,
            error: error.response?.data?.message || "Məlumat yüklənmədi",
          });
        }
      }
    }
    load();
    return () => controller.abort();
  }, [path, paramsKey, token]);
  return state;
}
```

### 23.2. Home Page və endirimli məhsullar — `HomeProducts.jsx`

Home Page üçün ilk 4 məhsulu istəmək bütün bazanı endirmək deyil. Endirimli blok üçün eyni komponentə `onlySale` verin.

```jsx
import { Link } from "react-router-dom";
import { useApi } from "./useApi";
import { SafeImage } from "./SafeImage";
import { Price } from "./Price";

export function HomeProducts({ onlySale = false }) {
  const { data, loading, error } = useApi("/products", {
    limit: 4,
    sort: "newest",
    ...(onlySale ? { onSale: true } : {}),
  });
  if (loading) return <p role="status">Məhsullar yüklənir…</p>;
  if (error) return <p role="alert">{error}</p>;
  if (!data?.length) return <p>Bu bölmədə məhsul yoxdur.</p>;
  return (
    <section>
      <h2>{onlySale ? "Endirimli məhsullar" : "Yeni məhsullar"}</h2>
      {data.map((product) => (
        <article key={product._id}>
          <Link to={`/products/${product._id}`}>
            <SafeImage path={product.images[0]} alt={product.name} />
            <h3>{product.name}</h3>
          </Link>
          <Price item={product} />
          <p>
            {product.inStock && product.stockQuantity > 0
              ? "Stokda var"
              : "Stokda yoxdur"}
          </p>
        </article>
      ))}
    </section>
  );
}
```

### 23.3. Kateqoriya kartları — `CategoryCards.jsx`

```jsx
import { Link } from "react-router-dom";
import { useApi } from "./useApi";
import { SafeImage } from "./SafeImage";

export function CategoryCards() {
  const { data, loading, error } = useApi("/categories");
  if (loading) return <p>Kateqoriyalar yüklənir…</p>;
  if (error) return <p role="alert">{error}</p>;
  if (!data?.length) return <p>Kateqoriya yoxdur.</p>;
  return (
    <nav>
      {data.map((category) => (
        <Link key={category._id} to={`/categories/${category.slug}`}>
          <SafeImage path={category.image} alt={category.name} />
          <span>{category.name}</span>
        </Link>
      ))}
    </nav>
  );
}
```

Collection kartı üçün eyni yanaşmada `/collections` oxuyub `collection.image`, `collection.name` və `collection.slug` istifadə edin. Metadata siyahılarında page göndərməyin. Header şəkli üçün yalnız Collection-un `headerImage` sahəsi mövcuddur.

### 23.4. Seçilmiş kateqoriyanın məhsulları — `CategoryPage.jsx`

```jsx
import { useState } from "react";
import { Link, useParams } from "react-router-dom";
import { useApi } from "./useApi";
import { Price } from "./Price";

export function CategoryPage() {
  const { category } = useParams();
  const [page, setPage] = useState(1);
  const { data, pagination, loading, error } = useApi(
    category ? `/categories/${encodeURIComponent(category)}` : null,
    { page, limit: 12 },
  );
  if (loading) return <p>Yüklənir…</p>;
  if (error) return <p role="alert">{error}</p>;
  if (!data) return <p>Kateqoriya seçilməyib.</p>;
  return (
    <section>
      <h1>{data.category.name}</h1>
      {!data.products.length && <p>Uyğun məhsul yoxdur.</p>}
      {data.products.map((product) => (
        <article key={product._id}>
          <Link to={`/products/${product._id}`}>{product.name}</Link>
          <Price item={product} />
        </article>
      ))}
      <button
        disabled={!pagination?.hasPrevPage}
        onClick={() => setPage((p) => p - 1)}
      >
        Əvvəlki
      </button>
      <button
        disabled={!pagination?.hasNextPage}
        onClick={() => setPage((p) => p + 1)}
      >
        Növbəti
      </button>
    </section>
  );
}
```

Başqa kateqoriyaya keçəndə page state-in sıfırlanması üçün route wrapper-i komponenti slug-a görə key-ləyir:

```jsx
import { useParams } from "react-router-dom";
import { CategoryPage } from "./CategoryPage";
export function CategoryRoute() {
  const { category } = useParams();
  return <CategoryPage key={category} />;
}
```

### 23.5. Product Details, qalereya, ölçülər və rəng keçidi — `ProductDetails.jsx`

```jsx
import { useEffect, useState } from "react";
import { Link, useParams } from "react-router-dom";
import { useApi } from "./useApi";
import { SafeImage } from "./SafeImage";
import { Price } from "./Price";

export function ProductDetails({ onAdd = () => {} }) {
  const { id } = useParams();
  const {
    data: product,
    loading,
    error,
  } = useApi(id ? `/products/${encodeURIComponent(id)}` : null);
  const [gallery, setGallery] = useState(null),
    [size, setSize] = useState("");
  useEffect(() => {
    setGallery(null);
    setSize("");
  }, [id]);
  if (loading) return <p>Məhsul yüklənir…</p>;
  if (error) return <p role="alert">{error}</p>;
  if (!product) return <p>Məhsul ID-si yoxdur.</p>;
  const available = product.inStock && product.stockQuantity > 0;
  return (
    <main>
      <h1>{product.name}</h1>
      <p>{product.subtitle}</p>
      <Price item={product} />
      {(gallery || product.images).map((path, i) => (
        <SafeImage
          key={path + i}
          path={path}
          alt={`${product.name}, ${i + 1}`}
        />
      ))}
      <div>
        {product.colorVariants.map((color) =>
          color.productId ? (
            <Link
              key={color.slug}
              to={`/products/${color.productId}`}
              aria-current={
                color.productId === product._id ? "page" : undefined
              }
            >
              {color.name}
            </Link>
          ) : (
            <button key={color.slug} onClick={() => setGallery(color.images)}>
              {color.name}
            </button>
          ),
        )}
      </div>
      <label>
        Ölçü
        <select value={size} onChange={(e) => setSize(e.target.value)}>
          <option value="">Seçin</option>
          {product.sizes.map((s) => (
            <option key={s}>{s}</option>
          ))}
        </select>
      </label>
      <button
        disabled={!available || (product.sizes.length > 0 && !size)}
        onClick={() =>
          onAdd({
            type: "product",
            productId: product._id,
            quantity: 1,
            ...(size ? { size } : {}),
          })
        }
      >
        Səbətə əlavə et
      </button>
      <p>{product.description}</p>
      <details>
        <summary>Məhsul detalları</summary>
        <p>{product.productDetailsDescription}</p>
        <ul>
          {product.productDetails.map((text, i) => (
            <li key={i}>{text}</li>
          ))}
        </ul>
      </details>
      <details>
        <summary>Qulluq</summary>
        <p>{product.careInstructions}</p>
      </details>
      <details>
        <summary>Oturuş</summary>
        <p>{product.fitting}</p>
      </details>
      <details>
        <summary>Çatdırılma və qaytarma</summary>
        <p>{product.shippingAndReturns}</p>
      </details>
      <h2>Əlaqəli bundle-lar</h2>
      {product.bundles.map((bundle) => (
        <article key={bundle._id}>
          <Link to={`/bundles/${bundle._id}`}>{bundle.name}</Link>
          <Price item={bundle} />
        </article>
      ))}
    </main>
  );
}
```

Yeni rəngə `productId` ilə keçmək yeni Product Details Request-i yaradır; əvvəlki məhsulun qiymətini/stokunu yeni rəngə köçürməyin. Description mətnini HTML kimi `dangerouslySetInnerHTML` ilə göstərməyə ehtiyac yoxdur. Ölçü seçmək backend-də hər ölçü üçün ayrı stok yaratmır.

### 23.6. Dinamik filter + search + sort + tam Pagination — `ProductBrowser.jsx`

Bu nümunədə products/page/totalPages/loading/error state-ləri ayrıca görünür. Search 300 ms gecikmə ilə göndərilir. Hər yeni sorğu əvvəlkini AbortController ilə ləğv edir. Facet sorğusuna page/limit/sort verilmədiyi üçün yalnız səhifə dəyişəndə seçimlər yenidən yüklənmir.

```jsx
import { useEffect, useState } from "react";
import axios from "axios";
import { Link } from "react-router-dom";
import api from "./api";
import { useApi } from "./useApi";
import { Price } from "./Price";

export function ProductBrowser({ scopeCategory = "", scopeCollection = "" }) {
  const [filters, setFilters] = useState({
    category: "",
    collection: "",
    color: [],
    size: [],
    minPrice: "",
    maxPrice: "",
    inStock: "",
    onSale: "",
    search: "",
  });
  const [search, setSearch] = useState("");
  const [page, setPage] = useState(1),
    [limit, setLimit] = useState(12),
    [sort, setSort] = useState("newest");
  const [products, setProducts] = useState([]),
    [totalPages, setTotalPages] = useState(0);
  const [pagination, setPagination] = useState(null),
    [loading, setLoading] = useState(true),
    [error, setError] = useState("");
  const [retry, setRetry] = useState(0);
  useEffect(() => {
    if (filters.search === search.trim()) return;
    const timer = setTimeout(() => {
      setFilters((f) => ({ ...f, search: search.trim() }));
      setPage(1);
    }, 300);
    return () => clearTimeout(timer);
  }, [search, filters.search]);
  const params = Object.fromEntries(
    Object.entries({ ...filters, scopeCategory, scopeCollection })
      .map(([key, value]) => [
        key,
        Array.isArray(value) ? value.join(",") : value,
      ])
      .filter(([, value]) => value !== ""),
  );
  const filterKey = JSON.stringify(params);
  const options = useApi("/products/filters", params);
  useEffect(() => {
    const controller = new AbortController();
    async function load() {
      setLoading(true);
      setError("");
      try {
        const response = await api.get("/products", {
          params: { ...JSON.parse(filterKey), page, limit, sort },
          signal: controller.signal,
        });
        if (!controller.signal.aborted) {
          setProducts(response.data.data);
          setPagination(response.data.pagination);
          setTotalPages(response.data.pagination.totalPages);
        }
      } catch (e) {
        if (!controller.signal.aborted && !axios.isCancel(e))
          setError(e.response?.data?.message || "Məhsullar yüklənmədi");
      } finally {
        if (!controller.signal.aborted) setLoading(false);
      }
    }
    load();
    return () => controller.abort();
  }, [filterKey, page, limit, sort, retry]);
  function update(key, value) {
    setFilters((f) => ({ ...f, [key]: value }));
    setPage(1);
  }
  function toggle(key, value) {
    update(
      key,
      filters[key].includes(value)
        ? filters[key].filter((v) => v !== value)
        : [...filters[key], value],
    );
  }
  const firstNumber = Math.max(1, Math.min(page - 2, totalPages - 4));
  const pageNumbers = Array.from(
    { length: Math.min(5, totalPages) },
    (_, i) => firstNumber + i,
  );
  return (
    <main>
      <label>
        Axtarış
        <input
          value={search}
          onChange={(e) => setSearch(e.target.value)}
          placeholder="Məsələn linen"
        />
      </label>
      {options.loading && <p>Filter seçimləri yenilənir…</p>}
      {options.error && <p role="alert">{options.error}</p>}
      {options.data && (
        <>
          {[
            ["category", options.data.categories],
            ["collection", options.data.collections],
          ].map(([key, entries]) => (
            <label key={key}>
              {key}
              <select
                value={filters[key]}
                onChange={(e) => update(key, e.target.value)}
              >
                <option value="">Hamısı</option>
                {entries.map((o) => (
                  <option key={o.slug} value={o.slug}>
                    {o.name} ({o.count})
                  </option>
                ))}
              </select>
            </label>
          ))}
          {[
            ["color", options.data.colors],
            ["size", options.data.sizes],
          ].map(([key, entries]) => (
            <fieldset key={key}>
              <legend>{key === "color" ? "Rəng" : "Ölçü"}</legend>
              {entries.map((o) => {
                const value = o.slug || o.name;
                return (
                  <label key={value}>
                    <input
                      type="checkbox"
                      checked={filters[key].includes(value)}
                      disabled={o.count === 0 && !filters[key].includes(value)}
                      onChange={() => toggle(key, value)}
                    />
                    {key === "color" && (
                      <span
                        aria-hidden="true"
                        style={{
                          display: "inline-block",
                          width: 16,
                          height: 16,
                          background: o.hex || "#808080",
                        }}
                      />
                    )}
                    {o.name} ({o.count})
                  </label>
                );
              })}
            </fieldset>
          ))}
          <label>
            Minimum qiymət
            <input
              type="number"
              min="0"
              step="0.01"
              value={filters.minPrice}
              onChange={(e) => update("minPrice", e.target.value)}
            />
          </label>
          <label>
            Maksimum qiymət
            <input
              type="number"
              min="0"
              step="0.01"
              value={filters.maxPrice}
              onChange={(e) => update("maxPrice", e.target.value)}
            />
          </label>
          <p>
            Mövcud qiymət aralığı: {options.data.priceRange.min ?? "—"} –{" "}
            {options.data.priceRange.max ?? "—"} USD
          </p>
          <label>
            Stok
            <select
              value={filters.inStock}
              onChange={(e) => update("inStock", e.target.value)}
            >
              <option value="">Hamısı</option>
              <option value="true">
                Var ({options.data.availability.inStock})
              </option>
              <option value="false">
                Yoxdur ({options.data.availability.outOfStock})
              </option>
            </select>
          </label>
          <label>
            Endirim
            <select
              value={filters.onSale}
              onChange={(e) => update("onSale", e.target.value)}
            >
              <option value="">Hamısı</option>
              <option value="true">
                Endirimli ({options.data.discounts.onSale})
              </option>
              <option value="false">
                Normal ({options.data.discounts.regularPrice})
              </option>
            </select>
          </label>
        </>
      )}
      <label>
        Sıralama
        <select
          value={sort}
          onChange={(e) => {
            setSort(e.target.value);
            setPage(1);
          }}
        >
          {[
            ["newest", "Ən yeni"],
            ["oldest", "Ən köhnə"],
            ["price_asc", "Qiymət artan"],
            ["price_desc", "Qiymət azalan"],
            ["name_asc", "Ad A–Z"],
            ["name_desc", "Ad Z–A"],
          ].map(([value, label]) => (
            <option key={value} value={value}>
              {label}
            </option>
          ))}
        </select>
      </label>
      <label>
        Səhifə ölçüsü
        <select
          value={limit}
          onChange={(e) => {
            setLimit(Number(e.target.value));
            setPage(1);
          }}
        >
          {[12, 24, 48, 100].map((n) => (
            <option key={n}>{n}</option>
          ))}
        </select>
      </label>
      {loading ? (
        <p role="status">Yüklənir…</p>
      ) : error ? (
        <p role="alert">
          {error}
          <button onClick={() => setRetry((r) => r + 1)}>Yenidən cəhd</button>
        </p>
      ) : products.length === 0 ? (
        <p>
          Uyğun məhsul yoxdur. Filter-i silin və ya qiymət aralığını
          genişləndirin.
        </p>
      ) : (
        products.map((p) => (
          <article key={p._id}>
            <Link to={`/products/${p._id}`}>{p.name}</Link>
            <Price item={p} />
          </article>
        ))
      )}
      <nav aria-label="Məhsul səhifələri">
        <button
          disabled={loading || !pagination?.hasPrevPage}
          onClick={() => setPage((p) => p - 1)}
        >
          Əvvəlki
        </button>
        {pageNumbers.map((n) => (
          <button
            key={n}
            disabled={loading || n === page}
            aria-current={n === page ? "page" : undefined}
            onClick={() => setPage(n)}
          >
            {n}
          </button>
        ))}
        <button
          disabled={loading || !pagination?.hasNextPage}
          onClick={() => setPage((p) => p + 1)}
        >
          Növbəti
        </button>
        <p>
          {pagination?.total ?? 0} məhsul · {page} / {Math.max(1, totalPages)}
        </p>
      </nav>
    </main>
  );
}
```

Bu nümunədə kateqoriya/kolleksiya single-select, rəng/ölçü multi-select-dir; API bütün bu növlərdə comma formatını dəstəkləyir. Sürətli checkbox dəyişikliklərində köhnə nəticə ləğv edilir. Çox intensiv filter panelində eyni debounce yanaşmasını digər input-lara da tətbiq etmək olar. Sabit kateqoriya səhifəsində `<ProductBrowser key={slug} scopeCategory={slug} />` verin. Route scope dəyişəndə key state-i yenidən başladır. Heç bir color/size/taxonomy seçimi hardcode edilməyib; yalnız serverin icazə verdiyi sort və limit dəyərləri statikdir.

### 23.7. Bundle kartları və detail — `BundlesView.jsx`

```jsx
import { Link, useParams } from "react-router-dom";
import { useApi } from "./useApi";
import { SafeImage } from "./SafeImage";
import { Price } from "./Price";

export function BundlesList({ onAdd = () => {} }) {
  const { data, loading, error } = useApi("/bundles", { page: 1, limit: 12 });
  if (loading) return <p>Bundle-lar yüklənir…</p>;
  if (error) return <p role="alert">{error}</p>;
  if (!data?.length) return <p>Aktiv bundle yoxdur.</p>;
  return (
    <section>
      {data.map((b) => (
        <article key={b._id}>
          <Link to={`/bundles/${b._id}`}>
            <SafeImage path={b.images[0]} alt={b.name} />
            <h2>{b.name}</h2>
          </Link>
          <Price item={b} />
          <p>
            {b.productCount} məhsul, {b.availableQuantity} bundle mövcuddur
          </p>
          <button
            disabled={!b.inStock}
            onClick={() =>
              onAdd({ type: "bundle", bundleId: b._id, quantity: 1 })
            }
          >
            Səbətə əlavə et
          </button>
        </article>
      ))}
    </section>
  );
}

export function BundleDetails({ onAdd = () => {} }) {
  const { id } = useParams();
  const {
    data: b,
    loading,
    error,
  } = useApi(id ? `/bundles/${encodeURIComponent(id)}` : null);
  if (loading) return <p>Yüklənir…</p>;
  if (error) return <p role="alert">{error}</p>;
  if (!b) return <p>Bundle seçilməyib.</p>;
  return (
    <main>
      <h1>{b.name}</h1>
      <p>{b.description}</p>
      <Price item={b} />
      {b.images.map((path, i) => (
        <SafeImage key={path + i} path={path} alt={`${b.name}, ${i + 1}`} />
      ))}
      <ul>
        {b.products.map((m) => (
          <li key={m.productId}>
            {m.product ? (
              <Link to={`/products/${m.productId}`}>{m.product.name}</Link>
            ) : (
              "Məhsul əlçatan deyil"
            )}{" "}
            × {m.quantity}
          </li>
        ))}
      </ul>
      <p>
        Ayrı alış cəmi: {b.individualFinalPriceTotal} USD. Fərq:{" "}
        {b.totalSavings} USD.
      </p>
      <button
        disabled={!b.inStock}
        onClick={() => onAdd({ type: "bundle", bundleId: b._id, quantity: 1 })}
      >
        Səbətə əlavə et
      </button>
    </main>
  );
}
```

Bu sadə bundle siyahısı ilk səhifəni göstərir; çox bundle olduqda response pagination-dakı dörd sahədən Previous/Next hesablayın. Bundle Details-dəki məhsul null olduqda link yaratmayın. Bundle ölçülərini seçən interfeys əlavə etsəniz səbətə `sizes: { productId: "M" }` də yaza bilərsiniz; seçilən etiketlər real məhsulun sizes array-indən gəlməlidir.

### 23.8. Register və Login — `AuthForm.jsx`

```jsx
import { useState } from "react";
import api from "./api";

export function AuthForm({ mode = "login", onAuthenticated = () => {} }) {
  const registering = mode === "register";
  const [name, setName] = useState(""),
    [email, setEmail] = useState(""),
    [password, setPassword] = useState("");
  const [loading, setLoading] = useState(false),
    [error, setError] = useState("");
  async function submit(event) {
    event.preventDefault();
    setLoading(true);
    setError("");
    try {
      const response = await api.post(
        registering ? "/auth/register" : "/auth/login",
        { ...(registering ? { name } : {}), email, password },
      );
      onAuthenticated(response.data.data); // { token, user }, parent state-də saxlanır
      setPassword("");
    } catch (e) {
      setError(e.response?.data?.message || "Giriş sorğusu alınmadı");
    } finally {
      setLoading(false);
    }
  }
  return (
    <form onSubmit={submit}>
      <h1>{registering ? "Qeydiyyat" : "Daxil ol"}</h1>
      {registering && (
        <label>
          Ad
          <input
            required
            minLength={2}
            maxLength={80}
            value={name}
            onChange={(e) => setName(e.target.value)}
            autoComplete="name"
          />
        </label>
      )}
      <label>
        Email
        <input
          required
          type="email"
          maxLength={254}
          value={email}
          onChange={(e) => setEmail(e.target.value)}
          autoComplete="email"
        />
      </label>
      <label>
        Parol
        <input
          required
          type="password"
          minLength={registering ? 8 : 1}
          value={password}
          onChange={(e) => setPassword(e.target.value)}
          autoComplete={registering ? "new-password" : "current-password"}
        />
      </label>
      {error && <p role="alert">{error}</p>}
      <button disabled={loading}>
        {loading
          ? "Göndərilir…"
          : registering
            ? "Qeydiyyatdan keç"
            : "Daxil ol"}
      </button>
    </form>
  );
}
```

`<AuthForm mode="register" onAuthenticated={setSession} />` qeydiyyat, `mode="login"` giriş üçündür. HTML minLength frontend rahatlığıdır; 72 UTF-8 byte yoxlamasını server edir. Parol/token console-a yazılmır, token URL query-də göndərilmir.

### 23.9. Cari istifadəçi və lokal logout — `AccountDemo.jsx`

```jsx
import { useState } from "react";
import { AuthForm } from "./AuthForm";
import { useApi } from "./useApi";

function Profile({ token }) {
  const {
    data: user,
    loading,
    error,
  } = useApi(token ? "/auth/me" : null, {}, token);
  if (loading) return <p>Profil yüklənir…</p>;
  if (error)
    return <p role="alert">{error}. Token bitibsə yenidən daxil olun.</p>;
  return user ? <p>Salam, {user.name}!</p> : null;
}
export function AccountDemo() {
  const [session, setSession] = useState(null);
  if (!session) return <AuthForm mode="login" onAuthenticated={setSession} />;
  return (
    <section>
      <Profile token={session.token} />
      <button onClick={() => setSession(null)}>Lokal çıxış</button>
    </section>
  );
}
```

Bu nümunə tokeni React yaddaşında saxlayır; refresh-dən sonra yenidən login lazımdır. Lokal çıxış backend-ə logout Request-i göndərmir və JWT-ni serverdə dərhal etibarsız etmir. Əsl tətbiqdə Authentication state-ni Context vasitəsilə paylaşmaq olar; burada ayrıca yeni sessiya sistemi qurulmur.

### 23.10. Checkout Request — `CheckoutButton.jsx`

Parent-dən `token`, login Response-dakı `user.id`, typed `items` array-i və uğur callback-i gəlir. Nümunə naməlum nəticəli retry üçün yalnız alış Body-sini sessionStorage-da saxlayır; token, parol və kart məlumatı burada saxlanmır.

```jsx
import { useRef, useState } from "react";
import api from "./api";

export function CheckoutButton({ token, userId, items, onPaid = () => {} }) {
  const [loading, setLoading] = useState(false),
    [error, setError] = useState(""),
    [payment, setPayment] = useState(null);
  const busy = useRef(false);
  async function checkout() {
    if (busy.current || payment) return;
    if (!token || !userId) {
      setError("Əvvəlcə daxil olun.");
      return;
    }
    if (!items.length) {
      setError("Səbət boşdur.");
      return;
    }
    busy.current = true;
    setLoading(true);
    setError("");
    const storageKey = `modimal:pending-checkout:${userId}`;
    try {
      const saved = sessionStorage.getItem(storageKey);
      let body = saved ? JSON.parse(saved) : null;
      if (body && JSON.stringify(body.items) !== JSON.stringify(items))
        throw new Error(
          "Əvvəlki sorğunun nəticəsi qeyri-müəyyəndir. Səbəti dəyişib yeni ödəniş yaratmayın; əvvəlki sorğunu eyni Body ilə tamamlayın.",
        );
      if (!body) {
        body = {
          paymentMethod: "demo",
          idempotencyKey: crypto.randomUUID(),
          items,
        };
        sessionStorage.setItem(storageKey, JSON.stringify(body));
      }
      const response = await api.post("/payment/checkout", body, {
        headers: { Authorization: `Bearer ${token}` },
      });
      setPayment(response.data); // paymentId və total kökdədir
      sessionStorage.removeItem(storageKey);
      onPaid(response.data); // parent səbəti təmizləyə bilər
    } catch (e) {
      if ([400, 401, 403].includes(e.response?.status))
        sessionStorage.removeItem(storageKey);
      setError(e.response?.data?.message || e.message || "Checkout alınmadı");
    } finally {
      busy.current = false;
      setLoading(false);
    }
  }
  return (
    <section>
      <button
        disabled={loading || !items.length || Boolean(payment)}
        onClick={checkout}
      >
        {loading ? "Yoxlanılır…" : "Demo checkout"}
      </button>
      {error && <p role="alert">{error}</p>}
      {payment && (
        <p>
          Uğurludur: {payment.paymentId}, {payment.total} {payment.currency}.
          Həqiqi pul tutulmayıb.
        </p>
      )}
    </section>
  );
}
```

Naməlum network/503 nəticəsində pending key avtomatik silinmir. 409-a kor-koranə yeni key ilə cavab verməyin. Nəticəsi aydın olan validation/auth səhvini düzəltmək olar; mürəkkəb inventar/idempotency vəziyyətini backend məsulu ilə dəqiqləşdirin. sessionStorage səbətin özünü bərpa etmir: refresh-dən sonra retry üçün həmin typed items Body-si də eyni qalmalıdır. Bu, tədris nümunəsidir, hazır kommersiya səbət/sifariş sistemi deyil.

Parent-də səbət state-i nümunəsi: `const [cart, setCart] = useState([])`. Product/Bundle komponentindən gələn `onAdd` ilə typed item əlavə edin; checkout-a `items={cart}` verin, `onPaid={() => setCart([])}` ilə uğurdan sonra təmizləyin. API-yə bütöv Product obyektini, qiymətləri və öz hesabladığınız total-ı göndərməyin.

### 23.11. React Router bağlantısı

Aşağıdakı route-lar yalnız sizin frontend-in ünvanlarıdır. Product URL-i üçün ID, Category üçün slug istifadə edilir. Lazımi komponentləri əvvəlki bloklardakı fayllardan import edin:

```jsx
import { BrowserRouter, Routes, Route } from "react-router-dom";
import { HomeProducts } from "./HomeProducts";
import { CategoryRoute } from "./CategoryRoute";
import { ProductDetails } from "./ProductDetails";
import { BundlesList, BundleDetails } from "./BundlesView";
import { ProductBrowser } from "./ProductBrowser";

export function DemoRoutes() {
  return (
    <BrowserRouter>
      <Routes>
        <Route path="/" element={<HomeProducts />} />
        <Route path="/products" element={<ProductBrowser />} />
        <Route path="/products/:id" element={<ProductDetails />} />
        <Route path="/categories/:category" element={<CategoryRoute />} />
        <Route path="/bundles" element={<BundlesList />} />
        <Route path="/bundles/:id" element={<BundleDetails />} />
      </Routes>
    </BrowserRouter>
  );
}
```

Bu route nümunəsində səbət callback-i bağlanmadığından Add düyməsi təkbaşına səbət saxlamır; əvvəlki parent state nümunəsi ilə `onAdd` prop-unu ötürün. Təlimat bütün frontend-i yaratmır, API inteqrasiyasının hissələrini göstərir.

<a id="mistakes"></a>

## 24. Tez-tez edilən səhvlər

| Səhv                                                   | Nəticə və düzəliş                                                                   |
| ------------------------------------------------------ | ----------------------------------------------------------------------------------- |
| Backend-i başlatmamaq                                  | Network error. Əvvəl terminalı və `/api/health`-i yoxlayın                          |
| Yanlış Base URL və ya `/api`-ni unutmaq                | 404/HTML cavabı. API Base URL `/api` ilə bitməlidir                                 |
| `/api`-ni iki dəfə yazmaq                              | `/api/api/products` yoxdur; instance-dan sonra `/products` yazın                    |
| Şəkil yoluna `/api` əlavə etmək                        | `/api/images/...` yoxdur; şəkil origin-i ayrıca istifadə edin                       |
| `undefined` ID göndərmək                               | Lazımsız 404. useParams/Response hazır olmadan Request etməyin                      |
| Product `_id`, legacy `id` və slug-ı qarışdırmaq       | Yeni məhsulda MOD alias-ı olmaya bilər; əsas Product identifikatoru `_id`-dir       |
| Category/Collection ID-sini path-ə yazmaq              | Bu endpoint-lər slug gözləyir                                                       |
| Yanlış Response sahəsini oxumaq                        | List `response.data.data`; taxonomy detail `data.products`; checkout total kökdədir |
| İxtiyari query-ni məcburi hesab etmək                  | Default siyahı page=1/limit=12 ilə işləyir; endpoint-in həqiqi tələblərini yoxlayın |
| Required Body/Header-i unutmaq                         | Register/login JSON, protected sorğu Bearer token tələb edir                        |
| `color[]` və ya təkrar query açarı göndərmək           | 400. Multi-select üçün comma string istifadə edin                                   |
| Boş filter göndərmək                                   | 400. Boş dəyərləri params-dan çıxarın                                               |
| Seçimləri hardcode etmək                               | Yeni rəng/ölçü görünməz. `/products/filters` oxuyun                                 |
| Bütün məhsulları endirib lokal filterləmək             | Yanlış count və yavaş interfeys. Backend filter/Pagination istifadə edin            |
| Filter/sort/limit dəyişib page-i saxlamamaq            | Köhnə page artıq yoxdur. page=1 edin                                                |
| Köhnə Request-in yeni nəticəni əvəz etməsi             | AbortController və ya ekvivalent request key/cancellation istifadə edin             |
| Facet-i hər page dəyişəndə yükləmək                    | Gərəksiz sorğudur; facet Pagination-dan asılı deyil                                 |
| Şəkli göstərmək üçün Axios işlətmək                    | Adi göstərilişdə `<img src>` kifayətdir                                             |
| Loading/empty/error-i ayırmamaq                        | Boş nəticə server xətası deyil; ayrıca UI göstərin                                  |
| Endirimi yenidən "əsas qiymət" kimi hesablamaq         | Göstərilişdə finalPrice, checkout-da server hesabı əsasdır                          |
| Sıfır discountedPrice-ı false saymaq                   | 100% endirim itir; `!== null` yoxlayın                                              |
| Product qrupunun bütün rənglərini eyni məhsul saymaq   | ID, stok və qiymətlər müstəqildir                                                   |
| Collection `bundles`-ı satın alına bilən bundle saymaq | Yeni entity üçün `/bundles`, metadata üçün `/collections/bundles`                   |
| Müştəri JWT-si yerinə admin cookie-yə arxalanmaq       | Müştəri protected API-si Authorization Bearer gözləyir                              |
| Checkout nəticəsini `response.data.data.total` oxumaq  | Checkout `response.data.total` verir                                                |
| Retry zamanı yeni key yaratmaq                         | Təkrar stok tutulmasına səbəb ola bilər; eyni alış key və Body-si saxlanır          |
| Bundle Pagination-da Product boolean-larını gözləmək   | Bundle dörd sahə verir; next/prev-i page və totalPages-dan hesablayın               |
| Backend secret-lərini VITE_ dəyişənlərinə qoymaq       | Frontend açıqdır. MongoDB/JWT secret yalnız backend-də qalır                        |
| Hazır bazada seed işlətmək                             | Mövcud qeydlər dəyişə bilər; yalnız razılaşdırılmış tədris bazasında                |

### Dəqiq sənədləşdirilə bilməyən hissələr

Canlı Atlas bazasına qoşulmadığımız üçün real məhsul ID-lərini, faktiki stok/qiymətləri, aktiv bundle-ların mövcudluğunu və hazır indeksləri təsdiqləmirik. Bunlar işləyən bazanızın Response-larından asılıdır. API kontraktı isə mövcud koddan yoxlanıb.

Ayrı customer logout, token refresh, müştəri parol bərpası, server səbəti, sifariş/receipt oxuma endpoint-i və per-size inventory yoxdur; ona görə mövcud imkan kimi sənədləşdirilməyib. Seed dataset referans xətası ayrıca qeyd edilib. Bu sənəd backend funksiyasını, Swagger-i, sxemləri və mövcud məlumatı dəyişdirmir.

<a id="cheat-sheet"></a>

## 25. API Cheat Sheet

``authHeaders = { Authorization: `Bearer ${token}` }`` şəklində qurulur. `productId`, `bundleId`, slug və Body dəyərləri əvvəlki bölmələrdəki Response/validation qaydalarına uyğun olmalıdır. Şəkil və Swagger üçün Axios yalnız proqramatik oxuma nümunəsidir; normalda img.src və brauzer ünvanını istifadə edin.

| Görüləcək iş                          | HTTP Method | Endpoint                       | Axios nümunəsi                                                         |
| ------------------------------------- | ----------- | ------------------------------ | ---------------------------------------------------------------------- |
| Məhsul siyahısı                       | GET         | `/api/products`                | `api.get("/products", { params: { page: 1, limit: 12 } })`             |
| Dinamik filter seçimləri              | GET         | `/api/products/filters`        | `api.get("/products/filters", { params: { scopeCategory: "pants" } })` |
| Məhsul detalları                      | GET         | `/api/products/:id`            | ``api.get(`/products/${productId}`)``                                  |
| Məhsulun açıq slug ünvanı             | GET         | `/api/products/slug/:slug`     | ``api.get(`/products/slug/${slug}`)``                                  |
| Kateqoriyalar                         | GET         | `/api/categories`              | `api.get("/categories")`                                               |
| Kateqoriya və məhsulları              | GET         | `/api/categories/:category`    | ``api.get(`/categories/${categorySlug}`)``                             |
| Kolleksiyalar və Modiweek metadata-sı | GET         | `/api/collections`             | `api.get("/collections")`                                              |
| Kolleksiya və məhsulları              | GET         | `/api/collections/:collection` | ``api.get(`/collections/${collectionSlug}`)``                          |
| Aktiv bundle siyahısı                 | GET         | `/api/bundles`                 | `api.get("/bundles", { params: { page: 1, limit: 12 } })`              |
| Bundle detalları                      | GET         | `/api/bundles/:id`             | ``api.get(`/bundles/${bundleId}`)``                                    |
| Bundle slug detalları                 | GET         | `/api/bundles/slug/:slug`      | ``api.get(`/bundles/slug/${slug}`)``                                   |
| Müştəri qeydiyyatı                    | POST        | `/api/auth/register`           | `api.post("/auth/register", { name, email, password })`                |
| Müştəri girişi                        | POST        | `/api/auth/login`              | `api.post("/auth/login", { email, password })`                         |
| Cari müştəri                          | GET         | `/api/auth/me`                 | `api.get("/auth/me", { headers: authHeaders })`                        |
| Demo checkout                         | POST        | `/api/payment/checkout`        | `api.post("/payment/checkout", body, { headers: authHeaders })`        |
| Prosesin işləməsi                     | GET         | `/api/health`                  | `api.get("/health")`                                                   |
| Baza hazırlığı                        | GET         | `/api/ready`                   | `api.get("/ready")`                                                    |
| Statik şəkil                          | GET         | `/images/:filename`            | `axios.get(imageUrl(path), { responseType: "blob" })`                  |
| Yayımlanmış MP4-ü oynatmaq            | GET         | `/videos/:filename`            | `video` elementinin src ünvanı; Axios lazım deyil                      |
| Video header-lərini yoxlamaq          | HEAD        | `/videos/:filename`            | `axios.head(videoUrl)`                                                 |
| Swagger interfeysi                    | GET         | `/api/docs/`                   | `api.get("/docs/", { responseType: "text" })`                          |

**Əlavə Modiweek qısa yolu:** `api.get("/collections/modiweek", { params: { day: "monday" } })`. Bu, yeni endpoint deyil, Collections endpoint-inin filterli istifadəsidir.

Yekun: əvvəl endpoint-in Response quruluşunu yoxlayın, real ID/slug istifadə edin, backend qiymətinə və filter/Pagination nəticəsinə əsaslanın. Sənəd yalnız müştəri frontend-i üçün inteqrasiya təlimatıdır.
