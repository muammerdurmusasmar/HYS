# HYS arayuz standardi

## Temel kural

`hys.client/src/pages/ItemsPage.jsx` veri listeleme ekranlari icin ana gorunum ve etkilesim referansidir. Yeni ekranlar farkli bir tema olusturmaz; bu ekrandaki yerlesim, renk paleti, yazi hiyerarsisi, bosluklar, tablo ve form davranislariyla uyumlu olur. Ekrana ozel islevler korunur, gereksiz stok veya hareket panelleri kopyalanmaz.

Bu standart tum HYS ekranlari icin gecerlidir; ItemsPage yalnizca gorsel referanstir ve kapsam disidir. Veri ekranlari disinda kalan giris, yapay zeka, yardim, ana ekran, guvenlik ve tercih ekranlari da ortak HYS yuzey, tipografi, form kontrolu, dugme ve durum gorunumlerini izler; kendilerine ozgu akislari ve bilgi duzenleri korunur.

## Veri listeleme ekranlari

- Beyaz icerik alani, tutarli sayfa bosluklari, baslik ve alt cizgi kullanilir.
- Yukleme, bos sonuc ve hata durumlari acik ve ayni gorunum dilinde gosterilir.
- Tablo ekranlarinda uygun oldugu olcude ortak `SortableTh`, `PaginationBar`, `ColumnGroupingBar`, `GroupedTableRows`, `ColumnVisibilityMenu`, `useTablePreferences` ve `useTableGrouping` araclari kullanilir.
- Kolon arama/filtreleme, siralama, sayfalama, secim ve disari aktarma yalnizca ekranin verisine ve yetkilerine uygun oldugunda eklenir.
- Kayit ekleme ve duzenleme formlari ortak modal ve form kontrol gorunumunu izler; alanlar ilgili ekranin ihtiyacina gore belirlenir.
- Duzenleme formlarinda `Tamam`/`Kaydet`, `Iptal`/`Vazgec` ve `Aktif` eylemleri alanlardan once formun ustunde, ayni satirda bu sirayla yer alir. Tum ekranlar `ActiveCancelActions` ortak bilesenini kullanir; submit eylemi satirin ilk ogesidir.
- Kayit formuna eklenen ve kullaniciya anlamli olan her alan liste tablosuna da sutun olarak eklenir; sutun siralama, filtreleme, gruplama ve kolon gorunurlugu ayarlarina dahil edilir. Iliskili tanim alanlari tabloda kod ve ad gibi okunabilir degerlerle gosterilir.
- Cari kartinda temel bilgiler, birden cok banka hesabinin tanimlandigi Banka Bilgileri ve eklerin yonetildigi Dosyalar sekmeleri bulunur. Banka adlari Banka Listesi tanimlarindan secilir; hesaplardan en fazla biri varsayilan yapilabilir. Faaliyet alani Faaliyet Listesi tanimlarindan secilir. Demirbas kartindaki Cari alani mevcut cari kartlarindan secim sunar.
- Cari kartinda Ulke, Sehir ve Ilce alanlari ilgili ulke/sehir/ilce tanimlarindan secilir; Ulke ID ve Kisim kullanici alanlari olarak gosterilmez.
- Aktif/pasif durumlari ortak rozet renkleriyle gosterilir. Kaydi silmek yerine pasife alma tercih edilir; silme gerekiyorsa ilgili is kurali uygulanir.
- Islem dugmeleri ve disari aktarma eylemleri hem arayuzde hem API yetkileriyle korunur.
- Tum filtre gorunumlerinde `Filtreleri Temizle` ve `Uygula` eylemleri filtre alanlarinin ustunde, filtre sayfasinin basliginin hemen altinda yer alir; filtre ekranlari ortak `PageFilterView` bilesenini kullanir. Tarih ve sayisal alanlar haric filtreler serbest metin yerine, ilgili kayit grubundaki mevcut degerlerden uretilen secim listeleri olur; secenekler sayfalama nedeniyle yalnizca ekranda yuklu satirlarla sinirlanmaz. Bos secim tum degerleri kapsar.
- Malzeme, depo, cari, varlik ve personel kartlarinda dosya ekleme ve varsayilan secimi duzenleme formunda yapilir. Bu kartlardaki dosya ekleme ve silme kaydetme oncesinde bekletilir; iptal edilirse degisiklik uygulanmaz. Ayni kayda ayni dosya adi ikinci kez eklenemez. Varsayilan dosya liste ekraninda duzenleme acmadan ikon dugmesiyle uygulama ici popup'ta goruntulenir; uzerine gelindiginde dugme etiketi gorunur. Resim, PDF, Excel/CSV, DOCX ve eski DOC dosyalari popup'ta onizlenir; DOC icerigi metin olarak gosterilir. Dosya API'si ilgili modulun okuma, guncelleme ve silme izinlerini kullanir; dosya turu ve boyutu sunucuda dogrulanir.
- Dosya ekleme ekranlarinda resimler yukleme oncesinde merkezden kirpilmis, kare 128 x 128 JPEG simgeye donusturulur; PDF ve Office dosyalari degistirilmeden yuklenir. Varsayilan dosya ve ana liste ikonu birbirinden bagimsiz secilir: yukleme sirasinda dosya varsayilani ve (yalnizca resimlerde) liste ikonu ayri seceneklerle isaretlenebilir. Ekli dosyalarda `Varsayılan seç` yildiz ve `Varsayılan ikon yap` resim simgeli, yan yana duran dugmelerdir; yalnizca simgeler gorunur, aciklamalari uzerine gelince belirir. Resim olmayan dosyalar ikon olamaz. Secilen resim malzeme, depo, cari, demirbas ve personel ana listelerindeki ortak `Görsel` sutununda gosterilir; varsayilan boyut sayfa basina 1 cm x 1 cm'dir ve `Görünüm ve Kişiselleştirme` ekraninda her sayfa icin 0,5-5 cm araliginda sistem genelinde genislik/yukseklik ayarlanabilir. Ikon sutunu goruntu kesilmeyecek sekilde en az ayarli genislige cikarilir. Bu akista `EntityAttachments` ve `DefaultAttachmentIcon` bilesenleri kullanilir.
- Tanım/master-data liste ekranlarında tek Excel butonu ortak `DefinitionExcelTransfer` bileşeniyle verilir; menü şablon indirme, Excel'e aktarma ve yükleme seçeneklerini içerir. Ayrı Excel'e Aktar butonu kullanılmaz. Buton, ekran başlığındaki mevcut Excel aktarım konumuna yerleştirilir ve `screenId` ile kendi alan şablonunu/API eşlemesini seçer.
- Hareket ekranlarında kullanılan tanımlarda `Varsayılan` işaretlenir. Yeni hareket kaydı açıldığında varsayılan aktif kayıt otomatik seçilir; varsayılan tanım yoksa mevcut ilk aktif kayıt seçilebilir.
- Her şablon ilgili tanımın alanlarını kullanır; zorunlu sütun/alan ve tür kontrolleri yüklemede yapılır, ayrıca satır API doğrulamasından geçer. Var olan veya aynı dosyada tekrarlanan tanımlar eklenmeden atlanır; sonuçta eklenen, atlanan ve hatalı satırlar bildirilir.
- Yeni tanım ekranları için `DefinitionExcelTransfer` içinde alan şeması/API eşlemesi eklenmeli ve ekran başlığında bileşen kendi `screenId` değeriyle kullanılmalıdır. Gizli bağlantı bilgileri şablona mevcut değer olarak yazılmaz; kullanıcıdan gelen sırlar sunucudaki şifreli saklama akışından geçmelidir.

## Ozel ekranlar

Giris, yapay zeka asistani, yardim ve ayarlar gibi tablo disi ekranlar kendi amacina uygun yerlesimi koruyabilir. Bunlar da HYS renk paleti, tipografi, dugme, form ve durum gorunumlerinden ayrilmaz.

## Yetki standardi

- `Admin` sistem rolu yerlesik ve degistirilemez; yeniden adlandirilamaz, izinleri duzenlenemez, pasife alinamaz veya silinemez.
- Etkin `Admin` rolundeki kullanici, dogrudan kullanici veya grup izin istisnalarindan bagimsiz olarak `PermissionCatalog.Codes` icindeki tum izinlere sahiptir.
- Admin hesabinin yonetim API'leriyle devre disi birakilmasi, Admin rolunun kaldirilmasi/aktarilmasi veya kullanici izinlerinin dogrudan degistirilmesi engellenir.
- Her yeni ekran/ozellik izni `PermissionCatalog.All` kataloguna eklenir. Baslangic yetkilendirme esitlemesi bu izni Admin rolune de atar; yeni ekranlar Admin'den ayri manuel izin gerektirmez.
- Rol yonetimi ve etkin izin cozumu icin regresyon testleri, Admin'in katalogdaki mevcut tum izinlere sahip oldugunu ve rolunun degistirilemedigini dogrular.
- Yetki katalogu ile rol/grup/kullanici izin ekranlari izinleri ana menu sirasinda gruplar; her modulun menu izni kendi grubunun ilk satirinda gosterilir. Arama izin adini, kodunu ve ana modul adini filtreler; eslesmeyen gruplar gizlenir.

## Is emri yetkileri

- Is emri malzeme cikisi `work-orders.material-issue` izniyle korunur. Stok dusum zamani `work-orders.material-issue-policy.manage` ile yonetilir; kaydedilen malzeme satiri kaldirildiginda bagli stok hareketi pasiflestirilir.
- Is emri maliyet alanlari `work-orders.cost.read` izni olmadan arayuzde gosterilmez ve API'den sunulmaz.
- Is emri stok dusum zamani yeni emirler icin kayit aninda veya is emri kapatildiginda calisacak sekilde ayarlanabilir.
- Varlik/demirbas kartlarinda `Bakim gerektirir` secenegi acik olan kayitlar Is Emri varlik listesinde secilebilir; diger demirbaslar genel varlik listesinde kalir ancak Is Emri varligi olarak kullanilmaz.

## Gelistirme kontrol listesi

- `ItemsPage.jsx` ile karsilastir; yeni ve degistirilen ekranlarda farkli tema olusturma.
- Uygun ortak bileşen ve hook'lari yeniden kullan; ekranlar arasi ayni davranisi elle yeniden uygulama.
- Masaustu ve dar gorunumlerde tasma/yerlesimi kontrol et.
- Yukleme, hata, bos liste ve yetkisiz durumlarini kontrol et.
