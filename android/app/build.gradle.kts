plugins { id("com.android.application"); id("org.jetbrains.kotlin.android") }
val astralVersion = "0.17.12"
// Astral Resource Engine V1 RC1 integration candidate; not published.
val astralBuildCode = 241
android {
    namespace = "com.aiyer.astralarchive"
    packaging.dex.useLegacyPackaging = true
    compileSdk = 35
    defaultConfig { applicationId = "com.aiyer.astralarchive"; minSdk = 29; targetSdk = 35; versionCode = astralBuildCode; versionName = astralVersion }
    defaultConfig { testInstrumentationRunner = "androidx.test.runner.AndroidJUnitRunner" }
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
    from(rootProject.file("recruit-preview"))
    from(rootProject.projectDir.parentFile) { exclude("assets/character/official/CHR-900002/r1/**","assets/lobby-recruit-carousel/limited-slaytia.png","assets/lobby-recruit-carousel/limited-felicia.png","assets/lobby-recruit-carousel/regular-stars.png","assets/recruitment/slaytia.webp","assets/recruitment/felicia.webp","assets/recruitment/regular-stars-showcase.webp"); include("*.html", "*.js", "*.css", "*.webmanifest", "assets/**"); exclude("service-worker.js", "assets/icons/icon-1024-truecolor.png")
        // Android-only exclusions: keep originals in Git and web deployment.
        exclude("assets/landscape/file_000000001c6082118d4984880eaf2623.png",
            "assets/landscape/file_000000003cb88211944b175f91761241.png",
            "assets/landscape/file_000000003e108211be4037ee80911a48.png",
            "assets/landscape/file_000000005fd08211bb6f5bb6cc67b9b1.png",
            "assets/landscape/file_00000000a2a482118e68bed6adc48ca8.png",
            "assets/landscape/file_00000000ca0882119dcee9d2cd1387e6.png",
            "assets/landscape/file_00000000cf6c820780363923389c7f99.png",
            "assets/landscape/file_00000000e1dc81fabaf71bbdc49c0bbf.png",
            "assets/landscape/astral-nav-v021-redrawn.png",
            "assets/audio/sfx/Astral_V7_Comparison.wav",
            "assets/interaction/data-flow-v3/**",
            "assets/interaction/data-flow-v4/**") }
    // Exclude legacy art only when no tracked source mentions its filename.
    val legacyArt = "a_highly_detailed_anime_style_fantasy_celestial_b.png"
    val sourceRoot = rootProject.projectDir.parentFile
    val referenceFiles = fileTree(sourceRoot) {
        include("**/*.html", "**/*.js", "**/*.css", "**/*.json", "**/*.webmanifest", "**/*.kt", "**/*.java", "**/*.xml", "**/*.svg")
        exclude(".git/**", "**/build/**", "**/.gradle/**", "node_modules/**", "resource-updates/**")
    }
    inputs.files(referenceFiles)
    val optimizer = rootProject.file("tools/pack_png.py")
    inputs.file(optimizer)
    exclude { details ->
        details.path == "assets/landscape/$legacyArt" &&
            referenceFiles.none { it.readText().contains(legacyArt) }
    }
    into(layout.buildDirectory.dir("generated/web"))
    exclude("android-build-version.js")
    inputs.property("astralVersion", astralVersion)
    inputs.property("astralBuildCode", astralBuildCode)
    doLast {
        if (System.getenv("GITHUB_ACTIONS") == "true") {
            project.exec { commandLine("python3", optimizer.absolutePath, destinationDir.absolutePath) }
        }
        destinationDir.resolve("android-build-version.js").writeText("window.AstralBuildVersion = \"$astralVersion\";\nwindow.AstralBuildCode = $astralBuildCode;\n")
    }
}
tasks.named("preBuild") { dependsOn(syncWeb) }
dependencies { androidTestImplementation("androidx.test:runner:1.6.2"); androidTestImplementation("androidx.test.ext:junit:1.2.1"); implementation("androidx.webkit:webkit:1.12.1"); implementation("androidx.core:core:1.13.1") }
