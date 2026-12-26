import groovy.json.JsonSlurper

plugins {
    id("com.android.application")
    id("org.jetbrains.kotlin.android")
    id("org.jetbrains.kotlin.plugin.compose")
}

val appVersion = (JsonSlurper().parse(rootDir.resolve("../package.json")) as Map<*, *>)["version"].toString().let { System.getenv("ELDAHEEH_TV_VERSION") ?: it }

android {
    namespace = "io.github.jabaliov.eldaheeh.tv"
    compileSdk = 35
    defaultConfig {
        applicationId = "io.github.jabaliov.eldaheeh.tv"
        minSdk = 23
        targetSdk = 35
        versionName = appVersion
        versionCode = appVersion.split(".").fold(0) { a, p -> a * 100 + p.toInt() }
    }
    val store = System.getenv("ELDAHEEH_KEYSTORE")
    if (store != null) signingConfigs.create("release") {
        storeFile = file(store)
        storeType = "PKCS12"
        storePassword = System.getenv("ELDAHEEH_KEYSTORE_PASSWORD")
        keyAlias = "eldaheeh"
        keyPassword = System.getenv("ELDAHEEH_KEYSTORE_PASSWORD")
    }
    buildTypes.getByName("release") {
        isMinifyEnabled = true
        proguardFiles(getDefaultProguardFile("proguard-android-optimize.txt"))
        signingConfig = signingConfigs.findByName("release") ?: signingConfigs.getByName("debug")
    }
    buildFeatures.compose = true
    buildFeatures.buildConfig = true
    compileOptions { sourceCompatibility = JavaVersion.VERSION_17; targetCompatibility = JavaVersion.VERSION_17 }
    kotlinOptions.jvmTarget = "17"
    // نفس فهرس نسخة الكمبيوتر
    sourceSets["main"].assets.srcDir(layout.buildDirectory.dir("catalog"))
}

val copyCatalog by tasks.registering(Copy::class) {
    from(rootDir.resolve("../data/catalog.json"), rootDir.resolve("../data/tracks.json"))
    into(layout.buildDirectory.dir("catalog"))
}
tasks.named("preBuild") { dependsOn(copyCatalog) }

dependencies {
    implementation(platform("androidx.compose:compose-bom:2024.12.01"))
    implementation("androidx.compose.foundation:foundation")
    implementation("androidx.compose.ui:ui")
    implementation("androidx.activity:activity-compose:1.9.3")
    implementation("androidx.lifecycle:lifecycle-viewmodel-compose:2.8.7")
    implementation("androidx.tv:tv-material:1.0.0")
    implementation("io.coil-kt:coil-compose:2.7.0")
}
