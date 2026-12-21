plugins { id("com.android.application"); id("org.jetbrains.kotlin.android") }
val astralVersion = "0.18.0"
// Candidate only. A new distributable APK must use a new, higher build code.
val astralBuildCode = 303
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
    // Ship byte-identical official art, still checked against the live manifest.
    from(rootProject.projectDir.parentFile.resolve("resource-updates/231/2/assets/character/official/CHR-900001/r1")) {
        include("avatar.png", "portrait.png", "battle-portrait.png")
        into("assets/character/official/CHR-900001/r1")
    }
    // r2 art is byte-identical to r1; the WebView interceptor aliases r2 URLs to r1.
    from(rootProject.projectDir.parentFile) { exclude("assets/lobby-recruit-carousel/limited-slaytia.png","assets/lobby-recruit-carousel/limited-felicia.png","assets/lobby-recruit-carousel/regular-stars.png","assets/recruitment/slaytia.webp","assets/recruitment/felicia.webp","assets/recruitment/regular-stars-showcase.webp"); include("*.html", "*.js", "*.css", "*.webmanifest", "assets/**"); exclude("service-worker.js", "assets/icons/icon-1024-truecolor.png")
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
            "assets/interaction/data-flow-v4/**",
            // Unreferenced legacy editor SVGs stay in Git for the web authoring client.
            "assets/interface/*.svg",
            "assets/editor/*.svg",
            "assets/weapon/*.svg",
            "assets/navigation/*.svg") }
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
    val slimUi = rootProject.file("tools/slim_ui.py")
    inputs.file(slimUi)
    val webpOptimizer = rootProject.file("tools/optimize_stage_webp.py")
    inputs.file(webpOptimizer)
    exclude { details ->
        details.path == "assets/landscape/$legacyArt" &&
            referenceFiles.none { it.readText().contains(legacyArt) }
    }
    into(layout.buildDirectory.dir("generated/web"))
    exclude("android-build-version.js")
    // Authoring and isolated installation tools are distributed separately from the game.
    exclude("android-equipment-gallery.js", "android-equipment-gallery.css", "android-rc2-feed-ui.js", "astral-rc2-feed.js", "astral-release-studio.html", "astral-release-studio.js", "astral-release-studio-ui.js", "astral-release-studio.css", "astral-equipment-studio.html", "astral-equipment-studio-ui.js", "astral-studio-bridge.html", "astral-studio-bridge.js", "astral-studio-bridge-ui.js", "astral-studio-bridge.css", "astral-character-express.html", "astral-character-express-ui.js")
    // Standalone web authoring can continue outside the player APK.
    exclude("index.html", "landscape.html", "development.html", "android-character-editor.js", "android-character-schema.js", "android-world-rich.js",
        "astral-character-express.js", "astral-character-deployer.js",
        "navigation800.js", "ocr754.js", "combat-workbench-v54.js", "effect-design-v57.js", "assets/terminal-atlas/edit.png")
    exclude("archive-store.js", "android-data-management.js", "android-data-management.css",
        "android-character-roster.js", "android-loadout.js", "android-world-images.js",
        "assets/data-management-v1/**", "assets/terminal-atlas/data.png")
    inputs.property("astralVersion", astralVersion)
    inputs.property("astralBuildCode", astralBuildCode)
    doLast {
        if (System.getenv("GITHUB_ACTIONS") == "true") {
            project.exec { commandLine("python3", optimizer.absolutePath, destinationDir.absolutePath) }
        }
        project.exec { commandLine("python3", slimUi.absolutePath, destinationDir.absolutePath) }
        project.exec { commandLine("python3", webpOptimizer.absolutePath, destinationDir.absolutePath) }
        destinationDir.resolve("android-build-version.js").writeText("window.AstralBuildVersion = \"$astralVersion\";\nwindow.AstralBuildCode = $astralBuildCode;\n")
    }
}
tasks.named("preBuild") { dependsOn(syncWeb) }
dependencies { androidTestImplementation("androidx.test:runner:1.6.2"); androidTestImplementation("androidx.test.ext:junit:1.2.1"); implementation("androidx.webkit:webkit:1.12.1"); implementation("androidx.core:core:1.13.1"); implementation("androidx.activity:activity:1.9.3"); testImplementation("junit:junit:4.13.2"); testImplementation("org.json:json:20240303") }


