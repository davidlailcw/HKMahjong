// swift-tools-version: 5.9
import PackageDescription

let package = Package(
    name: "HKMahjongEngine",
    platforms: [
        .iOS(.v17),
        .macOS(.v14)
    ],
    products: [
        .library(
            name: "HKMahjongEngine",
            targets: ["HKMahjongEngine"]
        )
    ],
    targets: [
        .target(
            name: "HKMahjongEngine",
            path: "Sources/HKMahjongEngine"
        ),
        .testTarget(
            name: "HKMahjongEngineTests",
            dependencies: ["HKMahjongEngine"],
            path: "Tests/HKMahjongEngineTests"
        )
    ]
)
