# Lớp @Serializable: thư viện kotlinx.serialization đã kèm quy tắc giữ serializer.
-keepattributes *Annotation*, InnerClasses
-keep,includedescriptorclasses class buzz.livyatan.chanso.**$$serializer { *; }
-keepclassmembers class buzz.livyatan.chanso.** {
    *** Companion;
}
-keepclasseswithmembers class buzz.livyatan.chanso.** {
    kotlinx.serialization.KSerializer serializer(...);
}
