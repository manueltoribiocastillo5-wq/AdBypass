#!/usr/bin/env python3
"""Write MuroCero.xcodeproj/project.pbxproj and the shared scheme.

The Xcode project is checked in; this script only keeps the object graph
consistent when the file layout changes. MuroCero ships six independent Safari
Web Extension targets, one per filter category, plus the containing app.

Run from the repo root:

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

VERSION = "2.0.5"
BUILD_NUMBER = "8"
DNS_PROXY_BUNDLE = "MuroCeroDNSProxy"
DNS_PROXY_BUNDLE_ID = "com.murocero.app.dnsproxy"

CATEGORIES = [
    ("general", "MuroCeroGeneral", "MuroCero General"),
    ("other", "MuroCeroOther", "MuroCero Otros"),
    ("custom", "MuroCeroCustom", "MuroCero Personalizado"),
    ("privacy", "MuroCeroPrivacy", "MuroCero Privacidad"),
    ("social", "MuroCeroSocial", "MuroCero Redes sociales"),
    ("security", "MuroCeroSecurity", "MuroCero Seguridad"),
]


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
ext_targets = {cid: Obj(f"target:ext:{cid}", bundle) for cid, bundle, _ in CATEGORIES}
dns_target = Obj("target:dnsproxy", DNS_PROXY_BUNDLE)
main_group = Obj("group:main", "Main")
products_group = Obj("group:products", "Products")
app_group = Obj("group:MuroCero", "MuroCero")
app_src_group = Obj("group:MuroCero/App", "App")
ext_group = Obj("group:MuroCeroExtension", "MuroCeroExtension")
shared_res_group = Obj("group:MuroCeroExtension/Resources", "Resources")
extensions_group = Obj("group:MuroCeroExtension/Extensions", "Extensions")
category_groups = {cid: Obj(f"group:Extensions/{cid}", f"{cid.capitalize()} Resources") for cid, _, _ in CATEGORIES}
dns_group = Obj("group:MuroCeroDNSProxy", "MuroCeroDNSProxy")

# File references: key -> (path, file type, source tree, comment)
FILE_REFS: dict[str, tuple[str, str, str, str]] = {
    "app": ("MuroCero.app", "wrapper.application", "BUILT_PRODUCTS_DIR", "MuroCero.app"),
    "MuroCeroApp.swift": ("MuroCeroApp.swift", "sourcecode.swift", "<group>", "MuroCeroApp.swift"),
    "ContentView.swift": ("ContentView.swift", "sourcecode.swift", "<group>", "ContentView.swift"),
    "WebView.swift": ("WebView.swift", "sourcecode.swift", "<group>", "WebView.swift"),
    "NativeBridge.swift": ("NativeBridge.swift", "sourcecode.swift", "<group>", "NativeBridge.swift"),
    "DNSController.swift": ("DNSController.swift", "sourcecode.swift", "<group>", "DNSController.swift"),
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
    "background.js": ("background.js", "sourcecode.javascript", "<group>", "background.js"),
    "shared:_locales": ("_locales", "folder", "<group>", "_locales"),
    "shared:content": ("content", "folder", "<group>", "content"),
    "shared:popup": ("popup", "folder", "<group>", "popup"),
    "shared:icons": ("icons", "folder", "<group>", "icons"),
    "DNSProxyProvider.swift": ("DNSProxyProvider.swift", "sourcecode.swift", "<group>", "DNSProxyProvider.swift"),
    "dnsproxy-Info.plist": ("Info.plist", "text.plist.xml", "<group>", "Info.plist"),
    "dnsproxy-iOS.entitlements": ("MuroCeroDNSProxy-iOS.entitlements", "text.plist.entitlements", "<group>", "MuroCeroDNSProxy-iOS.entitlements"),
    "dnsproxy-macOS.entitlements": ("MuroCeroDNSProxy-macOS.entitlements", "text.plist.entitlements", "<group>", "MuroCeroDNSProxy-macOS.entitlements"),
    "dnsprod": (f"{DNS_PROXY_BUNDLE}.appex", "wrapper.app-extension", "BUILT_PRODUCTS_DIR", f"{DNS_PROXY_BUNDLE}.appex"),
}

for cid, bundle, _ in CATEGORIES:
    FILE_REFS[f"{cid}:manifest.json"] = ("manifest.json", "text.json", "<group>", "manifest.json")
    FILE_REFS[f"{cid}:generated"] = ("generated", "folder", "<group>", "generated")
    FILE_REFS[f"{cid}:rules"] = ("rules", "folder", "<group>", "rules")
    FILE_REFS[f"extprod:{cid}"] = (f"{bundle}.appex", "wrapper.app-extension", "BUILT_PRODUCTS_DIR", f"{bundle}.appex")

file_obj = {key: Obj(f"fileref:{key}", meta[3]) for key, meta in FILE_REFS.items()}

# Build files: (target, phase, file key, comment, settings)
BUILD_FILES: list[tuple[str, str, str, str, str | None]] = []


def add_build(target: str, phase: str, key: str, settings: str | None = None):
    BUILD_FILES.append((target, phase, key, f"{FILE_REFS[key][3]} in {phase}", settings))


for name in ("MuroCeroApp.swift", "ContentView.swift", "WebView.swift", "NativeBridge.swift", "DNSController.swift", "StoreKitManager.swift", "SharedConfig.swift"):
    add_build("app", "Sources", name)
add_build("app", "Resources", "Assets.xcassets")
add_build("app", "Resources", "WebUI")
for cid, _, _ in CATEGORIES:
    add_build("app", "Embed Foundation Extensions", f"extprod:{cid}", "settings = {ATTRIBUTES = (RemoveHeadersOnCopy, ); };")
add_build("app", "Embed Foundation Extensions", "dnsprod", "settings = {ATTRIBUTES = (RemoveHeadersOnCopy, ); };")

add_build("dnsproxy", "Sources", "DNSProxyProvider.swift")

for cid, _, _ in CATEGORIES:
    target_key = f"ext:{cid}"
    add_build(target_key, "Sources", "SafariWebExtensionHandler.swift")
    add_build(target_key, "Sources", "SharedConfig.swift")
    for key in ("background.js", "shared:_locales", "shared:content", "shared:popup", "shared:icons", f"{cid}:manifest.json", f"{cid}:generated", f"{cid}:rules"):
        add_build(target_key, "Resources", key)

build_obj = {(entry[0], entry[1], entry[2]): Obj(f"buildfile:{entry[0]}:{entry[1]}:{entry[2]}", entry[3]) for entry in BUILD_FILES}

phases: dict[str, Obj] = {
    "app.Sources": Obj("phase:app.Sources", "Sources"),
    "app.Frameworks": Obj("phase:app.Frameworks", "Frameworks"),
    "app.Resources": Obj("phase:app.Resources", "Resources"),
    "app.Embed": Obj("phase:app.Embed", "Embed Foundation Extensions"),
    "dnsproxy.Sources": Obj("phase:dnsproxy.Sources", "Sources"),
    "dnsproxy.Frameworks": Obj("phase:dnsproxy.Frameworks", "Frameworks"),
    "dnsproxy.Resources": Obj("phase:dnsproxy.Resources", "Resources"),
}
for cid, _, _ in CATEGORIES:
    phases[f"ext:{cid}.Sources"] = Obj(f"phase:ext:{cid}.Sources", "Sources")
    phases[f"ext:{cid}.Frameworks"] = Obj(f"phase:ext:{cid}.Frameworks", "Frameworks")
    phases[f"ext:{cid}.Resources"] = Obj(f"phase:ext:{cid}.Resources", "Resources")

proxies = {cid: Obj(f"proxy:ext:{cid}", "PBXContainerItemProxy") for cid, _, _ in CATEGORIES}
dependencies = {cid: Obj(f"dependency:ext:{cid}", "PBXTargetDependency") for cid, _, _ in CATEGORIES}
dns_proxy = Obj("proxy:dnsproxy", "PBXContainerItemProxy")
dns_dependency = Obj("dependency:dnsproxy", "PBXTargetDependency")

project_list = Obj("configlist:project", 'Build configuration list for PBXProject "MuroCero"')
app_list = Obj("configlist:app", 'Build configuration list for PBXNativeTarget "MuroCero"')
ext_lists = {cid: Obj(f"configlist:ext:{cid}", f'Build configuration list for PBXNativeTarget "{bundle}"') for cid, bundle, _ in CATEGORIES}
dns_list = Obj("configlist:dnsproxy", f'Build configuration list for PBXNativeTarget "{DNS_PROXY_BUNDLE}"')
configs = {
    "project.Debug": Obj("config:project:Debug", "Debug"),
    "project.Release": Obj("config:project:Release", "Release"),
    "app.Debug": Obj("config:app:Debug", "Debug"),
    "app.Release": Obj("config:app:Release", "Release"),
}
for cid, _, _ in CATEGORIES:
    configs[f"ext:{cid}.Debug"] = Obj(f"config:ext:{cid}:Debug", "Debug")
    configs[f"ext:{cid}.Release"] = Obj(f"config:ext:{cid}:Release", "Release")
configs["dnsproxy.Debug"] = Obj("config:dnsproxy:Debug", "Debug")
configs["dnsproxy.Release"] = Obj("config:dnsproxy:Release", "Release")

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
				MTL_FAST_MATH = YES;
				SWIFT_VERSION = 5.0;"""

PROJECT_DEBUG = PROJECT_COMMON + """
				DEBUG_INFORMATION_FORMAT = dwarf;
				ENABLE_TESTABILITY = YES;
				GCC_DYNAMIC_NO_PIC = NO;
				GCC_OPTIMIZATION_LEVEL = 0;
				GCC_PREPROCESSOR_DEFINITIONS = (
					"DEBUG=1",
					"$(inherited)",
				);
				MTL_ENABLE_DEBUG_INFO = INCLUDE_SOURCE;
				ONLY_ACTIVE_ARCH = YES;
				SWIFT_ACTIVE_COMPILATION_CONDITIONS = "DEBUG $(inherited)";
				SWIFT_OPTIMIZATION_LEVEL = "-Onone";"""

PROJECT_RELEASE = PROJECT_COMMON + """
				DEBUG_INFORMATION_FORMAT = "dwarf-with-dsym";
				ENABLE_NS_ASSERTIONS = NO;
				MTL_ENABLE_DEBUG_INFO = NO;
				SWIFT_COMPILATION_MODE = wholemodule;
				SWIFT_OPTIMIZATION_LEVEL = "-O";
				VALIDATE_PRODUCT = YES;"""

APP_COMMON = f"""\
				ASSETCATALOG_COMPILER_APPICON_NAME = AppIcon;
				ASSETCATALOG_COMPILER_GLOBAL_ACCENT_COLOR_NAME = AccentColor;
				"CODE_SIGN_ENTITLEMENTS[sdk=iphone*]" = "MuroCero/App/MuroCero-iOS.entitlements";
				"CODE_SIGN_ENTITLEMENTS[sdk=macosx*]" = "MuroCero/App/MuroCero-macOS.entitlements";
				CODE_SIGN_STYLE = Automatic;
				CURRENT_PROJECT_VERSION = {BUILD_NUMBER};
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
				MARKETING_VERSION = {VERSION};
				PRODUCT_BUNDLE_IDENTIFIER = com.murocero.app;
				PRODUCT_NAME = "$(TARGET_NAME)";
				SDKROOT = auto;
				SUPPORTED_PLATFORMS = "iphoneos iphonesimulator macosx";
				SUPPORTS_MACCATALYST = NO;
				SWIFT_EMIT_LOC_STRINGS = YES;
				SWIFT_VERSION = 5.0;
				TARGETED_DEVICE_FAMILY = "1,2";"""


def ext_common(cid: str, bundle: str, display_name: str) -> str:
    return f"""\
				APPLICATION_EXTENSION_API_ONLY = YES;
				"CODE_SIGN_ENTITLEMENTS[sdk=iphone*]" = "MuroCeroExtension/MuroCeroExtension-iOS.entitlements";
				"CODE_SIGN_ENTITLEMENTS[sdk=macosx*]" = "MuroCeroExtension/MuroCeroExtension-macOS.entitlements";
				CODE_SIGN_STYLE = Automatic;
				CURRENT_PROJECT_VERSION = {BUILD_NUMBER};
				GENERATE_INFOPLIST_FILE = NO;
				INFOPLIST_FILE = "MuroCeroExtension/Info.plist";
				IPHONEOS_DEPLOYMENT_TARGET = 18.0;
				LD_RUNPATH_SEARCH_PATHS = (
					"$(inherited)",
					"@executable_path/Frameworks",
					"@executable_path/../../Frameworks",
				);
				MACOSX_DEPLOYMENT_TARGET = 15.0;
				MARKETING_VERSION = {VERSION};
				PRODUCT_BUNDLE_IDENTIFIER = com.murocero.app.extension.{cid};
				PRODUCT_NAME = {bundle};
				SDKROOT = auto;
				SKIP_INSTALL = YES;
				SUPPORTED_PLATFORMS = "iphoneos iphonesimulator macosx";
				SUPPORTS_MACCATALYST = NO;
				SWIFT_EMIT_LOC_STRINGS = YES;
				SWIFT_VERSION = 5.0;
				TARGETED_DEVICE_FAMILY = "1,2";"""


DNS_COMMON = f"""\
				APPLICATION_EXTENSION_API_ONLY = YES;
				\"CODE_SIGN_ENTITLEMENTS[sdk=iphone*]\" = \"MuroCeroDNSProxy/MuroCeroDNSProxy-iOS.entitlements\";
				\"CODE_SIGN_ENTITLEMENTS[sdk=macosx*]\" = \"MuroCeroDNSProxy/MuroCeroDNSProxy-macOS.entitlements\";
				CODE_SIGN_STYLE = Automatic;
				CURRENT_PROJECT_VERSION = {BUILD_NUMBER};
				GENERATE_INFOPLIST_FILE = NO;
				INFOPLIST_FILE = \"MuroCeroDNSProxy/Info.plist\";
				IPHONEOS_DEPLOYMENT_TARGET = 18.0;
				LD_RUNPATH_SEARCH_PATHS = (
					\"$(inherited)\",
					\"@executable_path/Frameworks\",
					\"@executable_path/../../Frameworks\",
				);
				MACOSX_DEPLOYMENT_TARGET = 15.0;
				MARKETING_VERSION = {VERSION};
				PRODUCT_BUNDLE_IDENTIFIER = {DNS_PROXY_BUNDLE_ID};
				PRODUCT_NAME = {DNS_PROXY_BUNDLE};
				SDKROOT = auto;
				SKIP_INSTALL = YES;
				SUPPORTED_PLATFORMS = \"iphoneos iphonesimulator macosx\";
				SUPPORTS_MACCATALYST = NO;
				SWIFT_EMIT_LOC_STRINGS = YES;
				SWIFT_VERSION = 5.0;
				TARGETED_DEVICE_FAMILY = \"1,2\";"""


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


def group(obj: Obj, children: list[Obj], path: str | None = None, name: str | None = None) -> str:
    child_lines = "\n".join(f"\t\t\t\t{c.id} /* {c.comment} */," for c in children)
    parts = [f"\t\t{obj.id} /* {obj.comment} */ = {{", "\t\t\tisa = PBXGroup;", "\t\t\tchildren = (", child_lines, "\t\t\t);"]
    if name:
        parts.append(f"\t\t\tname = {q(name)};")
    if path is not None:
        parts.append(f"\t\t\tpath = {q(path)};")
    parts.append('\t\t\tsourceTree = "<group>";')
    parts.append("\t\t};")
    return "\n".join(parts)


# MARK: - Emit

lines: list[str] = ["// !$*UTF8*$!", "{", "\tarchiveVersion = 1;", "\tclasses = {", "\t};", "\tobjectVersion = 56;", "\tobjects = {"]

# PBXBuildFile
lines += ["", "/* Begin PBXBuildFile section */"]
for target, phase, key, comment, settings in BUILD_FILES:
    obj = build_obj[(target, phase, key)]
    extra = f" {settings}" if settings else ""
    lines.append(f"\t\t{obj.id} /* {comment} */ = {{isa = PBXBuildFile; fileRef = {file_obj[key].id} /* {FILE_REFS[key][3]} */;{extra} }};")
lines.append("/* End PBXBuildFile section */")

# PBXContainerItemProxy
lines += ["", "/* Begin PBXContainerItemProxy section */"]
for cid, bundle, _ in CATEGORIES:
    proxy = proxies[cid]
    lines.append(f"""\t\t{proxy.id} /* PBXContainerItemProxy */ = {{
\t\t\tisa = PBXContainerItemProxy;
\t\t\tcontainerPortal = {project.id} /* Project object */;
\t\t\tproxyType = 1;
\t\t\tremoteGlobalIDString = {ext_targets[cid].id};
\t\t\tremoteInfo = {bundle};
\t\t}};""")
lines.append(f"""\t\t{dns_proxy.id} /* PBXContainerItemProxy */ = {{
\t\t\tisa = PBXContainerItemProxy;
\t\t\tcontainerPortal = {project.id} /* Project object */;
\t\t\tproxyType = 1;
\t\t\tremoteGlobalIDString = {dns_target.id};
\t\t\tremoteInfo = {DNS_PROXY_BUNDLE};
\t\t}};""")
lines.append("/* End PBXContainerItemProxy section */")

# PBXCopyFilesBuildPhase
embed_builds = [build_obj[(e[0], e[1], e[2])] for e in BUILD_FILES if e[1] == "Embed Foundation Extensions"]
embed_files = "\n".join(f"\t\t\t\t{obj.id} /* {obj.comment} */," for obj in embed_builds)
lines += ["", "/* Begin PBXCopyFilesBuildPhase section */", f"""\t\t{phases['app.Embed'].id} /* Embed Foundation Extensions */ = {{
\t\t\tisa = PBXCopyFilesBuildPhase;
\t\t\tbuildActionMask = 2147483647;
\t\t\tdstPath = "";
\t\t\tdstSubfolderSpec = 13;
\t\t\tfiles = (
{embed_files}
\t\t\t);
\t\t\tname = "Embed Foundation Extensions";
\t\t\trunOnlyForDeploymentPostprocessing = 0;
\t\t}};""", "/* End PBXCopyFilesBuildPhase section */"]

# PBXFileReference
lines += ["", "/* Begin PBXFileReference section */"]
for key, (path, ftype, tree, comment) in FILE_REFS.items():
    obj = file_obj[key]
    extra = " includeInIndex = 0;" if key in ("app",) or key.startswith("extprod:") else ""
    lines.append(f"\t\t{obj.id} /* {comment} */ = {{isa = PBXFileReference;{extra} lastKnownFileType = {q(ftype) if '.' in ftype or ftype == 'folder' else ftype}; path = {q(path)}; sourceTree = {q(tree)}; }};")
lines.append("/* End PBXFileReference section */")

# PBXFrameworksBuildPhase
lines += ["", "/* Begin PBXFrameworksBuildPhase section */"]
for key in ["app.Frameworks", "dnsproxy.Frameworks"] + [f"ext:{cid}.Frameworks" for cid, _, _ in CATEGORIES]:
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
app_group_children = [app_src_group, file_obj["WebUI"], file_obj["app-Info.plist"]]
app_src_children = [file_obj[name] for name in ("MuroCeroApp.swift", "ContentView.swift", "WebView.swift", "NativeBridge.swift", "DNSController.swift", "StoreKitManager.swift", "SharedConfig.swift")]
app_src_children += [file_obj["Assets.xcassets"], file_obj["app-iOS.entitlements"], file_obj["app-macOS.entitlements"]]
ext_group_children = [
    file_obj["SafariWebExtensionHandler.swift"],
    file_obj["ext-Info.plist"],
    file_obj["ext-iOS.entitlements"],
    file_obj["ext-macOS.entitlements"],
    shared_res_group,
    extensions_group,
]
shared_res_children = [file_obj[key] for key in ("background.js", "shared:_locales", "shared:content", "shared:popup", "shared:icons")]
products_children = [file_obj["app"]] + [file_obj[f"extprod:{cid}"] for cid, _, _ in CATEGORIES] + [file_obj["dnsprod"]]

lines += ["", "/* Begin PBXGroup section */"]
lines.append(group(main_group, [app_group, dns_group, ext_group, products_group], name="Main"))
lines.append(group(products_group, products_children, path="Products"))
lines.append(group(app_group, app_group_children, path="MuroCero"))
lines.append(group(app_src_group, app_src_children, path="App"))
lines.append(group(ext_group, ext_group_children, path="MuroCeroExtension"))
lines.append(group(dns_group, [file_obj["DNSProxyProvider.swift"], file_obj["dnsproxy-Info.plist"], file_obj["dnsproxy-iOS.entitlements"], file_obj["dnsproxy-macOS.entitlements"]], path="MuroCeroDNSProxy"))
lines.append(group(shared_res_group, shared_res_children, path="Resources"))
lines.append(group(extensions_group, [category_groups[cid] for cid, _, _ in CATEGORIES], path="Extensions"))
for cid, _, _ in CATEGORIES:
    children = [file_obj[f"{cid}:manifest.json"], file_obj[f"{cid}:generated"], file_obj[f"{cid}:rules"]]
    lines.append(group(category_groups[cid], children, path=f"{cid}/Resources"))
lines.append("/* End PBXGroup section */")

# PBXNativeTarget
lines += ["", "/* Begin PBXNativeTarget section */"]
app_deps = "\n".join(f"\t\t\t\t{dependencies[cid].id} /* PBXTargetDependency */," for cid, _, _ in CATEGORIES) + f"\n\t\t\t\t{dns_dependency.id} /* PBXTargetDependency */,"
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
{app_deps}
\t\t\t);
\t\t\tname = MuroCero;
\t\t\tproductName = MuroCero;
\t\t\tproductReference = {file_obj['app'].id} /* MuroCero.app */;
\t\t\tproductType = "com.apple.product-type.application";
\t\t}};""")
for cid, bundle, _ in CATEGORIES:
    target = ext_targets[cid]
    lines.append(f"""\t\t{target.id} /* {bundle} */ = {{
\t\t\tisa = PBXNativeTarget;
\t\t\tbuildConfigurationList = {ext_lists[cid].id} /* {ext_lists[cid].comment} */;
\t\t\tbuildPhases = (
\t\t\t\t{phases[f'ext:{cid}.Sources'].id} /* Sources */,
\t\t\t\t{phases[f'ext:{cid}.Frameworks'].id} /* Frameworks */,
\t\t\t\t{phases[f'ext:{cid}.Resources'].id} /* Resources */,
\t\t\t);
\t\t\tbuildRules = (
\t\t\t);
\t\t\tdependencies = (
\t\t\t);
\t\t\tname = {bundle};
\t\t\tproductName = {bundle};
\t\t\tproductReference = {file_obj[f'extprod:{cid}'].id} /* {bundle}.appex */;
\t\t\tproductType = "com.apple.product-type.app-extension";
\t\t}};""")
lines.append(f"""\t\t{dns_target.id} /* {DNS_PROXY_BUNDLE} */ = {{
\t\t\tisa = PBXNativeTarget;
\t\t\tbuildConfigurationList = {dns_list.id} /* {dns_list.comment} */;
\t\t\tbuildPhases = (
\t\t\t\t{phases['dnsproxy.Sources'].id} /* Sources */,
\t\t\t\t{phases['dnsproxy.Frameworks'].id} /* Frameworks */,
\t\t\t\t{phases['dnsproxy.Resources'].id} /* Resources */,
\t\t\t);
\t\t\tbuildRules = (
\t\t\t);
\t\t\tdependencies = (
\t\t\t);
\t\t\tname = {DNS_PROXY_BUNDLE};
\t\t\tproductName = {DNS_PROXY_BUNDLE};
\t\t\tproductReference = {file_obj['dnsprod'].id} /* {DNS_PROXY_BUNDLE}.appex */;
\t\t\tproductType = \"com.apple.product-type.app-extension\";
\t\t}};""")
lines.append("/* End PBXNativeTarget section */")

# PBXProject
target_attrs = "\n".join(
    f"\t\t\t\t\t{target.id} = {{\n\t\t\t\t\t\tCreatedOnToolsVersion = 15.4;\n\t\t\t\t\t}};"
    for target in [app_target] + [ext_targets[cid] for cid, _, _ in CATEGORIES] + [dns_target]
)
targets_list = "\n".join(f"\t\t\t\t{target.id} /* {target.comment} */," for target in [app_target] + [ext_targets[cid] for cid, _, _ in CATEGORIES] + [dns_target])
lines += ["", "/* Begin PBXProject section */", f"""\t\t{project.id} /* Project object */ = {{
\t\t\tisa = PBXProject;
\t\t\tattributes = {{
\t\t\t\tBuildIndependentTargetsInParallel = 1;
\t\t\t\tLastSwiftUpdateCheck = 1540;
\t\t\t\tLastUpgradeCheck = 1540;
\t\t\t\tTargetAttributes = {{
{target_attrs}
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
{targets_list}
\t\t\t);
\t\t}};""", "/* End PBXProject section */"]

# PBXResourcesBuildPhase
lines += ["", "/* Begin PBXResourcesBuildPhase section */"]
for key in ["app.Resources", "dnsproxy.Resources"] + [f"ext:{cid}.Resources" for cid, _, _ in CATEGORIES]:
    target = "app" if key == "app.Resources" else ("dnsproxy" if key == "dnsproxy.Resources" else f"ext:{key.split(':')[1].split('.')[0]}")
    obj = phases[key]
    files = [build_obj[(e[0], e[1], e[2])] for e in BUILD_FILES if e[0] == target and e[1] == "Resources"]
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
lines += ["", "/* Begin PBXSourcesBuildPhase section */"]
for key in ["app.Sources", "dnsproxy.Sources"] + [f"ext:{cid}.Sources" for cid, _, _ in CATEGORIES]:
    target = "app" if key == "app.Sources" else ("dnsproxy" if key == "dnsproxy.Sources" else f"ext:{key.split(':')[1].split('.')[0]}")
    obj = phases[key]
    files = [build_obj[(e[0], e[1], e[2])] for e in BUILD_FILES if e[0] == target and e[1] == "Sources"]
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
lines += ["", "/* Begin PBXTargetDependency section */"]
for cid, bundle, _ in CATEGORIES:
    dep = dependencies[cid]
    lines.append(f"""\t\t{dep.id} /* PBXTargetDependency */ = {{
\t\t\tisa = PBXTargetDependency;
\t\t\ttarget = {ext_targets[cid].id} /* {bundle} */;
\t\t\ttargetProxy = {proxies[cid].id} /* PBXContainerItemProxy */;
\t\t}};""")
lines.append(f"""\t\t{dns_dependency.id} /* PBXTargetDependency */ = {{
\t\t\tisa = PBXTargetDependency;
\t\t\ttarget = {dns_target.id} /* {DNS_PROXY_BUNDLE} */;
\t\t\ttargetProxy = {dns_proxy.id} /* PBXContainerItemProxy */;
\t\t}};""")
lines.append("/* End PBXTargetDependency section */")

# XCBuildConfiguration
lines += ["", "/* Begin XCBuildConfiguration section */"]
lines.append(xc_build_config(configs["project.Debug"], "Debug", PROJECT_DEBUG))
lines.append(xc_build_config(configs["project.Release"], "Release", PROJECT_RELEASE))
lines.append(xc_build_config(configs["app.Debug"], "Debug", APP_COMMON))
lines.append(xc_build_config(configs["app.Release"], "Release", APP_COMMON))
for cid, bundle, display_name in CATEGORIES:
    lines.append(xc_build_config(configs[f"ext:{cid}.Debug"], "Debug", ext_common(cid, bundle, display_name)))
    lines.append(xc_build_config(configs[f"ext:{cid}.Release"], "Release", ext_common(cid, bundle, display_name)))
lines.append(xc_build_config(configs["dnsproxy.Debug"], "Debug", DNS_COMMON))
lines.append(xc_build_config(configs["dnsproxy.Release"], "Release", DNS_COMMON))
lines.append("/* End XCBuildConfiguration section */")

# XCConfigurationList
lines += ["", "/* Begin XCConfigurationList section */"]
lines.append(xc_config_list(project_list, configs["project.Debug"], configs["project.Release"]))
lines.append(xc_config_list(app_list, configs["app.Debug"], configs["app.Release"]))
for cid, _, _ in CATEGORIES:
    lines.append(xc_config_list(ext_lists[cid], configs[f"ext:{cid}.Debug"], configs[f"ext:{cid}.Release"]))
lines.append(xc_config_list(dns_list, configs["dnsproxy.Debug"], configs["dnsproxy.Release"]))
lines.append("/* End XCConfigurationList section */")

lines += ["\t};", f"\trootObject = {project.id} /* Project object */;", "}"]

PROJECT_DIR.mkdir(parents=True, exist_ok=True)
PBXPROJ.write_text("\n".join(lines) + "\n", encoding="utf-8")

# MARK: - Shared scheme

SCHEME_DIR.mkdir(parents=True, exist_ok=True)
build_entries = []
for target, buildable_name, blueprint_name in [(app_target, "MuroCero.app", "MuroCero")] + [
    (ext_targets[cid], f"{bundle}.appex", bundle) for cid, bundle, _ in CATEGORIES
] + [(dns_target, f"{DNS_PROXY_BUNDLE}.appex", DNS_PROXY_BUNDLE)]:
    build_entries.append(f"""         <BuildActionEntry
            buildForTesting = "YES"
            buildForRunning = "YES"
            buildForProfiling = "YES"
            buildForArchiving = "YES"
            buildForAnalyzing = "YES">
            <BuildableReference
               BuildableIdentifier = "primary"
               BlueprintIdentifier = "{target.id}"
               BuildableName = "{buildable_name}"
               BlueprintName = "{blueprint_name}"
               ReferencedContainer = "container:MuroCero.xcodeproj">
            </BuildableReference>
         </BuildActionEntry>""")
build_entries_text = "\n".join(build_entries)

SCHEME.write_text(f"""<?xml version="1.0" encoding="UTF-8"?>
<Scheme
   LastUpgradeVersion = "1540"
   version = "1.7">
   <BuildAction
      parallelizeBuildables = "YES"
      buildImplicitDependencies = "YES">
      <BuildActionEntries>
{build_entries_text}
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
