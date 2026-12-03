plugins { id("com.android.application"); id("org.jetbrains.kotlin.android") }
val astralVersion = "0.8.2"
android {
    namespace = "com.aiyer.astralarchive"
    compileSdk = 35
    defaultConfig { applicationId = "com.aiyer.astralarchive"; minSdk = 29; targetSdk = 35; versionCode = 52; versionName = astralVersion }
    signingConfigs {
        create("stable") {
            storeFile = System.getenv("ASTRAL_KEYSTORE_PATH")?.let { file(it) }
            storePassword = System.getenv("ASTRAL_STORE_PASSWORD")
            keyAlias = System.getenv("ASTRAL_KEY_ALIAS")
            keyPassword = System.getenv("ASTRAL_KEY_PASSWORD")
        }
    }
    buildTypes {
        getByName("release") { signingConfig = signingConfigs.getByName("stable") }
    }
    compileOptions { sourceCompatibility = JavaVersion.VERSION_17; targetCompatibility = JavaVersion.VERSION_17 }
    kotlinOptions { jvmTarget = "17" }
    sourceSets["main"].assets.srcDir(layout.buildDirectory.dir("generated/web"))
}
val syncWeb by tasks.registering(Sync::class) {
    from(rootProject.projectDir.parentFile) { include("*.html", "*.js", "*.css", "*.webmanifest", "assets/**"); exclude("service-worker.js") }
    into(layout.buildDirectory.dir("generated/web"))
    exclude("android-build-version.js")
    inputs.property("astralVersion", astralVersion)
    doLast {
        destinationDir.resolve("android-build-version.js").writeText("window.AstralBuildVersion = \"$astralVersion\";\n")
    }
}
tasks.named("preBuild") { dependsOn(syncWeb) }
dependencies { implementation("androidx.webkit:webkit:1.12.1") }
