#!/usr/bin/env python3
"""Write MuroCero.xcodeproj/project.pbxproj and the shared scheme.

The Xcode project is checked in; this script only keeps the object graph
consistent when the file layout changes. Run from the repo root:

    python3 tools/make-xcodeproj.py
"""

from __future__ import annotations

import hashlib
from pathlib import Path

ROOT = Path(__file__).resolve().parent.parent
PROJECT_DIR = ROOT / "MuroCero.xcodeproj"
PBXPROJ = PROJECT_DIR / "project.pbxproj"
SCHEME_DIR = PROJECT_DIR / "xcshareddata" / "xcschemes"
SCHEME = SCHEME_DIR / "MuroCero.xcscheme"


def uid(name: str) -> str:
    return hashlib.md5(name.encode("utf-8")).hexdigest()[:24].upper()


def q(value: str) -> str:
    """Quote a pbxproj value when it needs it."""
    safe = set("abcdefghijklmnopqrstuvwxyzABCDEFGHIJKLMNOPQRSTUVWXYZ0123456789_./")
    if value and all(char in safe for char in value):
        return value
    return '"' + value.replace("\\", "\\\\").replace('"', '\\"') + '"'


class Obj:
    def __init__(self, key: str, comment: str = ""):
        self.id = uid(key)
        self.comment = comment


# MARK: - Objects

project = Obj("project", "Project object")
app_target = Obj("target:app", "MuroCero")
ext_target = Obj("target:ext", "MuroCeroExtension")
main_group = Obj("group:main", "Main")
products_group = Obj("group:products", "Products")
app_group = Obj("group:MuroCero", "MuroCero")
app_src_group = Obj("group:MuroCero/App", "App")
ext_group = Obj("group:MuroCeroExtension", "MuroCeroExtension")
ext_resources_group = Obj("group:MuroCeroExtension/Resources", "Resources")

# File references: key -> (path, file type, source tree, comment, extra)
FILE_REFS: dict[str, tuple[str, str, str, str]] = {
    "app": ("MuroCero.app", "wrapper.application", "BUILT_PRODUCTS_DIR", "MuroCero.app"),
    "ext": ("MuroCeroExtension.appex", "wrapper.app-extension", "BUILT_PRODUCTS_DIR", "MuroCeroExtension.appex"),
    "MuroCeroApp.swift": ("MuroCeroApp.swift", "sourcecode.swift", "<group>", "MuroCeroApp.swift"),
    "ContentView.swift": ("ContentView.swift", "sourcecode.swift", "<group>", "ContentView.swift"),
    "WebView.swift": ("WebView.swift", "sourcecode.swift", "<group>", "WebView.swift"),
    "NativeBridge.swift": ("NativeBridge.swift", "sourcecode.swift", "<group>", "NativeBridge.swift"),
    "StoreKitManager.swift": ("StoreKitManager.swift", "sourcecode.swift", "<group>", "StoreKitManager.swift"),
    "SharedConfig.swift": ("SharedConfig.swift", "sourcecode.swift", "<group>", "SharedConfig.swift"),
    "SafariWebExtensionHandler.swift": ("SafariWebExtensionHandler.swift", "sourcecode.swift", "<group>", "SafariWebExtensionHandler.swift"),
    "Assets.xcassets": ("Assets.xcassets", "folder.assetcatalog", "<group>", "Assets.xcassets"),
    "WebUI": ("WebUI", "folder", "<group>", "WebUI"),
    "app-Info.plist": ("Info.plist", "text.plist.xml", "<group>", "Info.plist"),
    "app-iOS.entitlements": ("MuroCero-iOS.entitlements", "text.plist.entitlements", "<group>", "MuroCero-iOS.entitlements"),
    "app-macOS.entitlements": ("MuroCero-macOS.entitlements", "text.plist.entitlements", "<group>", "MuroCero-macOS.entitlements"),
    "ext-Info.plist": ("Info.plist", "text.plist.xml", "<group>", "Info.plist"),
    "ext-iOS.entitlements": ("MuroCeroExtension-iOS.entitlements", "text.plist.entitlements", "<group>", "MuroCeroExtension-iOS.entitlements"),
    "ext-macOS.entitlements": ("MuroCeroExtension-macOS.entitlements", "text.plist.entitlements", "<group>", "MuroCeroExtension-macOS.entitlements"),
    "manifest.json": ("manifest.json", "text.json", "<group>", "manifest.json"),
    "background.js": ("background.js", "sourcecode.javascript", "<group>", "background.js"),
    "glob:_locales": ("_locales", "folder", "<group>", "_locales"),
    "glob:content": ("content", "folder", "<group>", "content"),
    "glob:generated": ("generated", "folder", "<group>", "generated"),
    "glob:icons": ("icons", "folder", "<group>", "icons"),
    "glob:popup": ("popup", "folder", "<group>", "popup"),
    "glob:rules": ("rules", "folder", "<group>", "rules"),
}

file_obj = {key: Obj(f"fileref:{key}", meta[3]) for key, meta in FILE_REFS.items()}

# Build files: (target, phase, file key, comment, settings)
BUILD_FILES: list[tuple[str, str, str, str, str | None]] = []


def add_build(target: str, phase: str, key: str, settings: str | None = None):
    BUILD_FILES.append((target, phase, key, f"{FILE_REFS[key][3]} in {phase}", settings))


for name in ("MuroCeroApp.swift", "ContentView.swift", "WebView.swift", "NativeBridge.swift", "StoreKitManager.swift", "SharedConfig.swift"):
    add_build("app", "Sources", name)
add_build("app", "Resources", "Assets.xcassets")
add_build("app", "Resources", "WebUI")
add_build("app", "Embed Foundation Extensions", "ext", "settings = {ATTRIBUTES = (RemoveHeadersOnCopy, ); };")

add_build("ext", "Sources", "SafariWebExtensionHandler.swift")
add_build("ext", "Sources", "SharedConfig.swift")
for key in ("manifest.json", "background.js", "glob:_locales", "glob:content", "glob:generated", "glob:icons", "glob:popup", "glob:rules"):
    add_build("ext", "Resources", key)

build_obj = {(entry[0], entry[1], entry[2]): Obj(f"buildfile:{entry[0]}:{entry[1]}:{entry[2]}", entry[3]) for entry in BUILD_FILES}

# Build phases
phases = {
    "app.Sources": Obj("phase:app.Sources", "Sources"),
    "app.Frameworks": Obj("phase:app.Frameworks", "Frameworks"),
    "app.Resources": Obj("phase:app.Resources", "Resources"),
    "app.Embed": Obj("phase:app.Embed", "Embed Foundation Extensions"),
    "ext.Sources": Obj("phase:ext.Sources", "Sources"),
    "ext.Frameworks": Obj("phase:ext.Frameworks", "Frameworks"),
    "ext.Resources": Obj("phase:ext.Resources", "Resources"),
}

proxy = Obj("proxy:ext", "PBXContainerItemProxy")
dependency = Obj("dependency:ext", "PBXTargetDependency")

project_list = Obj("configlist:project", 'Build configuration list for PBXProject "MuroCero"')
app_list = Obj("configlist:app", 'Build configuration list for PBXNativeTarget "MuroCero"')
ext_list = Obj("configlist:ext", 'Build configuration list for PBXNativeTarget "MuroCeroExtension"')
configs = {
    "project.Debug": Obj("config:project:Debug", "Debug"),
    "project.Release": Obj("config:project:Release", "Release"),
    "app.Debug": Obj("config:app:Debug", "Debug"),
    "app.Release": Obj("config:app:Release", "Release"),
    "ext.Debug": Obj("config:ext:Debug", "Debug"),
    "ext.Release": Obj("config:ext:Release", "Release"),
}

# MARK: - Settings

PROJECT_COMMON = """\
				ALWAYS_SEARCH_USER_PATHS = NO;
				CLANG_ANALYZER_NONNULL = YES;
				CLANG_ENABLE_MODULES = YES;
				CLANG_ENABLE_OBJC_ARC = YES;
				CLANG_WARN_BOOL_CONVERSION = YES;
				CLANG_WARN_CONSTANT_CONVERSION = YES;
				CLANG_WARN_EMPTY_BODY = YES;
				CLANG_WARN_ENUM_CONVERSION = YES;
				CLANG_WARN_INT_CONVERSION = YES;
				CLANG_WARN_UNREACHABLE_CODE = YES;
				COPY_PHASE_STRIP = NO;
				DEAD_CODE_STRIPPING = YES;
				ENABLE_STRICT_OBJC_MSGSEND = YES;
				ENABLE_USER_SCRIPT_SANDBOXING = YES;
				GCC_NO_COMMON_BLOCKS = YES;
				GCC_WARN_64_TO_32_BIT_CONVERSION = YES;
				GCC_WARN_ABOUT_RETURN_TYPE = YES_ERROR;
				GCC_WARN_UNDECLARED_SELECTOR = YES;
				GCC_WARN_UNINITIALIZED_AUTOS = YES_AGGRESSIVE;
				GCC_WARN_UNUSED_FUNCTION = YES;
				GCC_WARN_UNUSED_VARIABLE = YES;
				LOCALIZATION_PREFERS_STRING_CATALOGS = YES;
				MTL_ENABLE_DEBUG_INFO = INCLUDE_SOURCE;
				MTL_FAST_MATH = YES;
				SWIFT_VERSION = 5.0;"""

PROJECT_DEBUG = PROJECT_COMMON.replace("MTL_ENABLE_DEBUG_INFO = INCLUDE_SOURCE;", "MTL_ENABLE_DEBUG_INFO = INCLUDE_SOURCE;") + """
				DEBUG_INFORMATION_FORMAT = dwarf;
				ENABLE_TESTABILITY = YES;
				GCC_DYNAMIC_NO_PIC = NO;
				GCC_OPTIMIZATION_LEVEL = 0;
				GCC_PREPROCESSOR_DEFINITIONS = (
					"DEBUG=1",
					"$(inherited)",
				);
				ONLY_ACTIVE_ARCH = YES;
				SWIFT_ACTIVE_COMPILATION_CONDITIONS = "DEBUG $(inherited)";
				SWIFT_OPTIMIZATION_LEVEL = "-Onone";"""

PROJECT_RELEASE = PROJECT_COMMON.replace("MTL_ENABLE_DEBUG_INFO = INCLUDE_SOURCE;", "MTL_ENABLE_DEBUG_INFO = NO;") + """
				DEBUG_INFORMATION_FORMAT = "dwarf-with-dsym";
				ENABLE_NS_ASSERTIONS = NO;
				SWIFT_COMPILATION_MODE = wholemodule;
				SWIFT_OPTIMIZATION_LEVEL = "-O";
				VALIDATE_PRODUCT = YES;"""

APP_COMMON = """\
				ASSETCATALOG_COMPILER_APPICON_NAME = AppIcon;
				ASSETCATALOG_COMPILER_GLOBAL_ACCENT_COLOR_NAME = AccentColor;
				"CODE_SIGN_ENTITLEMENTS[sdk=iphone*]" = "MuroCero/App/MuroCero-iOS.entitlements";
				"CODE_SIGN_ENTITLEMENTS[sdk=macosx*]" = "MuroCero/App/MuroCero-macOS.entitlements";
				CODE_SIGN_STYLE = Automatic;
				CURRENT_PROJECT_VERSION = 1;
				ENABLE_PREVIEWS = YES;
				GENERATE_INFOPLIST_FILE = NO;
				INFOPLIST_FILE = "MuroCero/Info.plist";
				IPHONEOS_DEPLOYMENT_TARGET = 18.0;
				LD_RUNPATH_SEARCH_PATHS = (
					"$(inherited)",
					"@executable_path/Frameworks",
					"@executable_path/../Frameworks",
				);
				MACOSX_DEPLOYMENT_TARGET = 15.0;
				MARKETING_VERSION = 1.0.0;
				PRODUCT_BUNDLE_IDENTIFIER = com.murocero.app;
				PRODUCT_NAME = "$(TARGET_NAME)";
				SDKROOT = auto;
				SUPPORTED_PLATFORMS = "iphoneos iphonesimulator macosx";
				SUPPORTS_MACCATALYST = NO;
				SWIFT_EMIT_LOC_STRINGS = YES;
				SWIFT_VERSION = 5.0;
				TARGETED_DEVICE_FAMILY = "1,2";"""

EXT_COMMON = """\
				APPLICATION_EXTENSION_API_ONLY = YES;
				"CODE_SIGN_ENTITLEMENTS[sdk=iphone*]" = "MuroCeroExtension/MuroCeroExtension-iOS.entitlements";
				"CODE_SIGN_ENTITLEMENTS[sdk=macosx*]" = "MuroCeroExtension/MuroCeroExtension-macOS.entitlements";
				CODE_SIGN_STYLE = Automatic;
				CURRENT_PROJECT_VERSION = 1;
				GENERATE_INFOPLIST_FILE = NO;
				INFOPLIST_FILE = "MuroCeroExtension/Info.plist";
				IPHONEOS_DEPLOYMENT_TARGET = 18.0;
				LD_RUNPATH_SEARCH_PATHS = (
					"$(inherited)",
					"@executable_path/Frameworks",
					"@executable_path/../../Frameworks",
				);
				MACOSX_DEPLOYMENT_TARGET = 15.0;
				MARKETING_VERSION = 1.0.0;
				PRODUCT_BUNDLE_IDENTIFIER = com.murocero.app.extension;
				PRODUCT_NAME = "$(TARGET_NAME)";
				SDKROOT = auto;
				SKIP_INSTALL = YES;
				SUPPORTED_PLATFORMS = "iphoneos iphonesimulator macosx";
				SUPPORTS_MACCATALYST = NO;
				SWIFT_EMIT_LOC_STRINGS = YES;
				SWIFT_VERSION = 5.0;
				TARGETED_DEVICE_FAMILY = "1,2";"""


def xc_build_config(obj: Obj, name: str, settings: str) -> str:
    return f"""\t\t{obj.id} /* {obj.comment} */ = {{
\t\t\tisa = XCBuildConfiguration;
\t\t\tbuildSettings = {{
{settings}
\t\t\t}};
\t\t\tname = {name};
\t\t}};"""


def xc_config_list(obj: Obj, debug: Obj, release: Obj) -> str:
    return f"""\t\t{obj.id} /* {obj.comment} */ = {{
\t\t\tisa = XCConfigurationList;
\t\t\tbuildConfigurations = (
\t\t\t\t{debug.id} /* Debug */,
\t\t\t\t{release.id} /* Release */,
\t\t\t);
\t\t\tdefaultConfigurationIsVisible = 0;
\t\t\tdefaultConfigurationName = Release;
\t\t}};"""


# MARK: - Emit

lines: list[str] = []
lines.append("// !$*UTF8*$!")
lines.append("{")
lines.append("\tarchiveVersion = 1;")
lines.append("\tclasses = {")
lines.append("\t};")
lines.append("\tobjectVersion = 56;")
lines.append("\tobjects = {")

# PBXBuildFile
lines.append("")
lines.append("/* Begin PBXBuildFile section */")
for target, phase, key, comment, settings in BUILD_FILES:
    obj = build_obj[(target, phase, key)]
    extra = f" {settings}" if settings else ""
    lines.append(f"\t\t{obj.id} /* {comment} */ = {{isa = PBXBuildFile; fileRef = {file_obj[key].id} /* {FILE_REFS[key][3]} */;{extra} }};")
lines.append("/* End PBXBuildFile section */")

# PBXContainerItemProxy
lines.append("")
lines.append("/* Begin PBXContainerItemProxy section */")
lines.append(f"""\t\t{proxy.id} /* PBXContainerItemProxy */ = {{
\t\t\tisa = PBXContainerItemProxy;
\t\t\tcontainerPortal = {project.id} /* Project object */;
\t\t\tproxyType = 1;
\t\t\tremoteGlobalIDString = {ext_target.id};
\t\t\tremoteInfo = MuroCeroExtension;
\t\t}};""")
lines.append("/* End PBXContainerItemProxy section */")

# PBXCopyFilesBuildPhase
embed_builds = [build_obj[(e[0], e[1], e[2])] for e in BUILD_FILES if e[1] == "Embed Foundation Extensions"]
lines.append("")
lines.append("/* Begin PBXCopyFilesBuildPhase section */")
embed_files = "\n".join(f"\t\t\t\t{obj.id} /* {obj.comment} */," for obj in embed_builds)
lines.append(f"""\t\t{phases['app.Embed'].id} /* Embed Foundation Extensions */ = {{
\t\t\tisa = PBXCopyFilesBuildPhase;
\t\t\tbuildActionMask = 2147483647;
\t\t\tdstPath = "";
\t\t\tdstSubfolderSpec = 13;
\t\t\tfiles = (
{embed_files}
\t\t\t);
\t\t\tname = "Embed Foundation Extensions";
\t\t\trunOnlyForDeploymentPostprocessing = 0;
\t\t}};""")
lines.append("/* End PBXCopyFilesBuildPhase section */")

# PBXFileReference
lines.append("")
lines.append("/* Begin PBXFileReference section */")
for key, (path, ftype, tree, comment) in FILE_REFS.items():
    obj = file_obj[key]
    extra = " includeInIndex = 0;" if key in ("app", "ext") else ""
    lines.append(f"\t\t{obj.id} /* {comment} */ = {{isa = PBXFileReference;{extra} lastKnownFileType = {q(ftype) if '.' in ftype or ftype == 'folder' else ftype}; path = {q(path)}; sourceTree = {q(tree)}; }};")
lines.append("/* End PBXFileReference section */")

# PBXFrameworksBuildPhase
lines.append("")
lines.append("/* Begin PBXFrameworksBuildPhase section */")
for key in ("app.Frameworks", "ext.Frameworks"):
    obj = phases[key]
    lines.append(f"""\t\t{obj.id} /* Frameworks */ = {{
\t\t\tisa = PBXFrameworksBuildPhase;
\t\t\tbuildActionMask = 2147483647;
\t\t\tfiles = (
\t\t\t);
\t\t\trunOnlyForDeploymentPostprocessing = 0;
\t\t}};""")
lines.append("/* End PBXFrameworksBuildPhase section */")

# PBXGroup
app_group_children = [
    app_src_group,
    file_obj["WebUI"],
    file_obj["app-Info.plist"],
]
app_src_children = [
    file_obj["MuroCeroApp.swift"],
    file_obj["ContentView.swift"],
    file_obj["WebView.swift"],
    file_obj["NativeBridge.swift"],
    file_obj["StoreKitManager.swift"],
    file_obj["SharedConfig.swift"],
    file_obj["Assets.xcassets"],
    file_obj["app-iOS.entitlements"],
    file_obj["app-macOS.entitlements"],
]
ext_group_children = [
    file_obj["SafariWebExtensionHandler.swift"],
    file_obj["ext-Info.plist"],
    file_obj["ext-iOS.entitlements"],
    file_obj["ext-macOS.entitlements"],
    ext_resources_group,
]
ext_resources_children = [
    file_obj["manifest.json"],
    file_obj["background.js"],
    file_obj["glob:_locales"],
    file_obj["glob:content"],
    file_obj["glob:generated"],
    file_obj["glob:icons"],
    file_obj["glob:popup"],
    file_obj["glob:rules"],
]


def group(obj: Obj, name: str | None, children: list[Obj], path: str | None = None, source_tree: str | None = None) -> str:
    child_lines = "\n".join(f"\t\t\t\t{c.id} /* {c.comment} */," for c in children)
    parts = [f"\t\t{obj.id} /* {obj.comment} */ = {{", "\t\t\tisa = PBXGroup;", "\t\t\tchildren = (", child_lines, "\t\t\t);"]
    if name and obj.comment == "Main":
        parts.append("\t\t\tname = Main;")
    if path is not None:
        parts.append(f"\t\t\tpath = {q(path)};")
    if source_tree is not None:
        parts.append(f"\t\t\tsourceTree = {source_tree};")
    else:
        parts.append('\t\t\tsourceTree = "<group>";')
    parts.append("\t\t};")
    return "\n".join(parts)


lines.append("")
lines.append("/* Begin PBXGroup section */")
lines.append(group(main_group, "Main", [app_group, ext_group, products_group]))
lines.append(group(products_group, "Products", [file_obj["app"], file_obj["ext"]], path="Products"))
lines.append(group(app_group, "MuroCero", app_group_children, path="MuroCero"))
lines.append(group(app_src_group, "App", app_src_children, path="App"))
lines.append(group(ext_group, "MuroCeroExtension", ext_group_children, path="MuroCeroExtension"))
lines.append(group(ext_resources_group, "Resources", ext_resources_children, path="Resources"))
lines.append("/* End PBXGroup section */")

# PBXNativeTarget
lines.append("")
lines.append("/* Begin PBXNativeTarget section */")
lines.append(f"""\t\t{app_target.id} /* MuroCero */ = {{
\t\t\tisa = PBXNativeTarget;
\t\t\tbuildConfigurationList = {app_list.id} /* {app_list.comment} */;
\t\t\tbuildPhases = (
\t\t\t\t{phases['app.Sources'].id} /* Sources */,
\t\t\t\t{phases['app.Frameworks'].id} /* Frameworks */,
\t\t\t\t{phases['app.Resources'].id} /* Resources */,
\t\t\t\t{phases['app.Embed'].id} /* Embed Foundation Extensions */,
\t\t\t);
\t\t\tbuildRules = (
\t\t\t);
\t\t\tdependencies = (
\t\t\t\t{dependency.id} /* PBXTargetDependency */,
\t\t\t);
\t\t\tname = MuroCero;
\t\t\tproductName = MuroCero;
\t\t\tproductReference = {file_obj['app'].id} /* MuroCero.app */;
\t\t\tproductType = "com.apple.product-type.application";
\t\t}};""")
lines.append(f"""\t\t{ext_target.id} /* MuroCeroExtension */ = {{
\t\t\tisa = PBXNativeTarget;
\t\t\tbuildConfigurationList = {ext_list.id} /* {ext_list.comment} */;
\t\t\tbuildPhases = (
\t\t\t\t{phases['ext.Sources'].id} /* Sources */,
\t\t\t\t{phases['ext.Frameworks'].id} /* Frameworks */,
\t\t\t\t{phases['ext.Resources'].id} /* Resources */,
\t\t\t);
\t\t\tbuildRules = (
\t\t\t);
\t\t\tdependencies = (
\t\t\t);
\t\t\tname = MuroCeroExtension;
\t\t\tproductName = MuroCeroExtension;
\t\t\tproductReference = {file_obj['ext'].id} /* MuroCeroExtension.appex */;
\t\t\tproductType = "com.apple.product-type.app-extension";
\t\t}};""")
lines.append("/* End PBXNativeTarget section */")

# PBXProject
lines.append("")
lines.append("/* Begin PBXProject section */")
lines.append(f"""\t\t{project.id} /* Project object */ = {{
\t\t\tisa = PBXProject;
\t\t\tattributes = {{
\t\t\t\tBuildIndependentTargetsInParallel = 1;
\t\t\t\tLastSwiftUpdateCheck = 1540;
\t\t\t\tLastUpgradeCheck = 1540;
\t\t\t\tTargetAttributes = {{
\t\t\t\t\t{app_target.id} = {{
\t\t\t\t\t\tCreatedOnToolsVersion = 15.4;
\t\t\t\t\t}};
\t\t\t\t\t{ext_target.id} = {{
\t\t\t\t\t\tCreatedOnToolsVersion = 15.4;
\t\t\t\t\t}};
\t\t\t\t}};
\t\t\t}};
\t\t\tbuildConfigurationList = {project_list.id} /* {project_list.comment} */;
\t\t\tcompatibilityVersion = "Xcode 14.0";
\t\t\tdevelopmentRegion = es;
\t\t\thasScannedForEncodings = 0;
\t\t\tknownRegions = (
\t\t\t\tes,
\t\t\t\tBase,
\t\t\t\ten,
\t\t\t\tpt,
\t\t\t\tfr,
\t\t\t\tde,
\t\t\t);
\t\t\tmainGroup = {main_group.id};
\t\t\tproductRefGroup = {products_group.id} /* Products */;
\t\t\tprojectDirPath = "";
\t\t\tprojectRoot = "";
\t\t\ttargets = (
\t\t\t\t{app_target.id} /* MuroCero */,
\t\t\t\t{ext_target.id} /* MuroCeroExtension */,
\t\t\t);
\t\t}};""")
lines.append("/* End PBXProject section */")

# PBXResourcesBuildPhase
lines.append("")
lines.append("/* Begin PBXResourcesBuildPhase section */")
for key, target, phase in (("app.Resources", "app", "Resources"), ("ext.Resources", "ext", "Resources")):
    obj = phases[key]
    files = [build_obj[(e[0], e[1], e[2])] for e in BUILD_FILES if e[0] == target and e[1] == phase]
    file_lines = "\n".join(f"\t\t\t\t{b.id} /* {b.comment} */," for b in files)
    lines.append(f"""\t\t{obj.id} /* Resources */ = {{
\t\t\tisa = PBXResourcesBuildPhase;
\t\t\tbuildActionMask = 2147483647;
\t\t\tfiles = (
{file_lines}
\t\t\t);
\t\t\trunOnlyForDeploymentPostprocessing = 0;
\t\t}};""")
lines.append("/* End PBXResourcesBuildPhase section */")

# PBXSourcesBuildPhase
lines.append("")
lines.append("/* Begin PBXSourcesBuildPhase section */")
for key, target, phase in (("app.Sources", "app", "Sources"), ("ext.Sources", "ext", "Sources")):
    obj = phases[key]
    files = [build_obj[(e[0], e[1], e[2])] for e in BUILD_FILES if e[0] == target and e[1] == phase]
    file_lines = "\n".join(f"\t\t\t\t{b.id} /* {b.comment} */," for b in files)
    lines.append(f"""\t\t{obj.id} /* Sources */ = {{
\t\t\tisa = PBXSourcesBuildPhase;
\t\t\tbuildActionMask = 2147483647;
\t\t\tfiles = (
{file_lines}
\t\t\t);
\t\t\trunOnlyForDeploymentPostprocessing = 0;
\t\t}};""")
lines.append("/* End PBXSourcesBuildPhase section */")

# PBXTargetDependency
lines.append("")
lines.append("/* Begin PBXTargetDependency section */")
lines.append(f"""\t\t{dependency.id} /* PBXTargetDependency */ = {{
\t\t\tisa = PBXTargetDependency;
\t\t\ttarget = {ext_target.id} /* MuroCeroExtension */;
\t\t\ttargetProxy = {proxy.id} /* PBXContainerItemProxy */;
\t\t}};""")
lines.append("/* End PBXTargetDependency section */")

# XCBuildConfiguration
lines.append("")
lines.append("/* Begin XCBuildConfiguration section */")
lines.append(xc_build_config(configs["project.Debug"], "Debug", PROJECT_DEBUG))
lines.append(xc_build_config(configs["project.Release"], "Release", PROJECT_RELEASE))
lines.append(xc_build_config(configs["app.Debug"], "Debug", APP_COMMON))
lines.append(xc_build_config(configs["app.Release"], "Release", APP_COMMON))
lines.append(xc_build_config(configs["ext.Debug"], "Debug", EXT_COMMON))
lines.append(xc_build_config(configs["ext.Release"], "Release", EXT_COMMON))
lines.append("/* End XCBuildConfiguration section */")

# XCConfigurationList
lines.append("")
lines.append("/* Begin XCConfigurationList section */")
lines.append(xc_config_list(project_list, configs["project.Debug"], configs["project.Release"]))
lines.append(xc_config_list(app_list, configs["app.Debug"], configs["app.Release"]))
lines.append(xc_config_list(ext_list, configs["ext.Debug"], configs["ext.Release"]))
lines.append("/* End XCConfigurationList section */")

lines.append("\t};")
lines.append(f"\trootObject = {project.id} /* Project object */;")
lines.append("}")

PROJECT_DIR.mkdir(parents=True, exist_ok=True)
PBXPROJ.write_text("\n".join(lines) + "\n", encoding="utf-8")

# MARK: - Shared scheme

SCHEME_DIR.mkdir(parents=True, exist_ok=True)
SCHEME.write_text(f"""<?xml version="1.0" encoding="UTF-8"?>
<Scheme
   LastUpgradeVersion = "1540"
   version = "1.7">
   <BuildAction
      parallelizeBuildables = "YES"
      buildImplicitDependencies = "YES">
      <BuildActionEntries>
         <BuildActionEntry
            buildForTesting = "YES"
            buildForRunning = "YES"
            buildForProfiling = "YES"
            buildForArchiving = "YES"
            buildForAnalyzing = "YES">
            <BuildableReference
               BuildableIdentifier = "primary"
               BlueprintIdentifier = "{app_target.id}"
               BuildableName = "MuroCero.app"
               BlueprintName = "MuroCero"
               ReferencedContainer = "container:MuroCero.xcodeproj">
            </BuildableReference>
         </BuildActionEntry>
         <BuildActionEntry
            buildForTesting = "YES"
            buildForRunning = "YES"
            buildForProfiling = "YES"
            buildForArchiving = "YES"
            buildForAnalyzing = "YES">
            <BuildableReference
               BuildableIdentifier = "primary"
               BlueprintIdentifier = "{ext_target.id}"
               BuildableName = "MuroCeroExtension.appex"
               BlueprintName = "MuroCeroExtension"
               ReferencedContainer = "container:MuroCero.xcodeproj">
            </BuildableReference>
         </BuildActionEntry>
      </BuildActionEntries>
   </BuildAction>
   <TestAction
      buildConfiguration = "Debug"
      selectedDebuggerIdentifier = "Xcode.DebuggerFoundation.Debugger.LLDB"
      selectedLauncherIdentifier = "Xcode.DebuggerFoundation.Launcher.LLDB"
      shouldUseLaunchSchemeArgsEnv = "YES">
      <Testables>
      </Testables>
   </TestAction>
   <LaunchAction
      buildConfiguration = "Debug"
      selectedDebuggerIdentifier = "Xcode.DebuggerFoundation.Debugger.LLDB"
      selectedLauncherIdentifier = "Xcode.DebuggerFoundation.Launcher.LLDB"
      launchStyle = "0"
      useCustomWorkingDirectory = "NO"
      ignoresPersistentStateOnLaunch = "NO"
      debugDocumentVersioning = "YES"
      debugServiceExtension = "internal"
      allowLocationSimulation = "YES">
      <BuildableProductRunnable
         runnableDebuggingMode = "0">
         <BuildableReference
            BuildableIdentifier = "primary"
            BlueprintIdentifier = "{app_target.id}"
            BuildableName = "MuroCero.app"
            BlueprintName = "MuroCero"
            ReferencedContainer = "container:MuroCero.xcodeproj">
         </BuildableReference>
      </BuildableProductRunnable>
   </LaunchAction>
   <ProfileAction
      buildConfiguration = "Release"
      shouldUseLaunchSchemeArgsEnv = "YES"
      savedToolIdentifier = ""
      useCustomWorkingDirectory = "NO"
      debugDocumentVersioning = "YES">
      <BuildableProductRunnable
         runnableDebuggingMode = "0">
         <BuildableReference
            BuildableIdentifier = "primary"
            BlueprintIdentifier = "{app_target.id}"
            BuildableName = "MuroCero.app"
            BlueprintName = "MuroCero"
            ReferencedContainer = "container:MuroCero.xcodeproj">
         </BuildableReference>
      </BuildableProductRunnable>
   </ProfileAction>
   <AnalyzeAction
      buildConfiguration = "Debug">
   </AnalyzeAction>
   <ArchiveAction
      buildConfiguration = "Release"
      revealArchiveInOrganizer = "YES">
   </ArchiveAction>
</Scheme>
""", encoding="utf-8")

print(f"Wrote {PBXPROJ.relative_to(ROOT)} and {SCHEME.relative_to(ROOT)}")
