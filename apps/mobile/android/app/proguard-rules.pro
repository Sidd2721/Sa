# Add project specific ProGuard rules here.
# You can control the set of applied configuration files using the
# proguardFiles setting in build.gradle.
#
# For more details, see
#   http://developer.android.com/guide/developing/tools/proguard.html

# Preserve Capacitor plugin classes, @PluginMethod bridges, and native auth/storage plugins under R8 minification.
-keep @com.getcapacitor.annotation.CapacitorPlugin class * { *; }
-keepclassmembers class * {
    @com.getcapacitor.PluginMethod <methods>;
}
-keep class org.sadhana.app.** { *; }
-keep class ee.forgr.capacitor.social.login.** { *; }
-keep class com.capacitorjs.plugins.** { *; }

# Keep stack trace line numbers (without personal data).
-keepattributes SourceFile,LineNumberTable
