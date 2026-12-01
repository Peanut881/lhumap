-- V15 migration: execute once in LHU3DCampusDB via SSMS. Does not delete existing tables.
IF OBJECT_ID(N'dbo.PanoramaScenes',N'U') IS NULL
CREATE TABLE dbo.PanoramaScenes(
 SceneID INT IDENTITY(1,1) PRIMARY KEY,
 SceneCode NVARCHAR(30) NOT NULL UNIQUE,
 SceneName NVARCHAR(120) NOT NULL,
 BuildingCode NVARCHAR(20) NULL,
 ImagePath NVARCHAR(300) NULL,
 SourceType NVARCHAR(30) NOT NULL DEFAULT N'待上傳',
 SourceCredit NVARCHAR(300) NULL,
 LicenseNote NVARCHAR(500) NULL,
 IsPublished BIT NOT NULL DEFAULT 0,
 CreatedAt DATETIME2 NOT NULL DEFAULT SYSUTCDATETIME()
);
IF OBJECT_ID(N'dbo.PanoramaLinks',N'U') IS NULL
CREATE TABLE dbo.PanoramaLinks(
 LinkID INT IDENTITY(1,1) PRIMARY KEY,
 FromSceneID INT NOT NULL REFERENCES dbo.PanoramaScenes(SceneID),
 ToSceneID INT NOT NULL REFERENCES dbo.PanoramaScenes(SceneID),
 Yaw FLOAT NOT NULL DEFAULT 0,
 Pitch FLOAT NOT NULL DEFAULT -15,
 CONSTRAINT UQ_PanoramaLinks UNIQUE(FromSceneID,ToSceneID)
);
DECLARE @Seed TABLE (Code NVARCHAR(30),Name NVARCHAR(120),Building NVARCHAR(20));
INSERT INTO @Seed VALUES
(N'P01',N'校門口',NULL),(N'P02',N'F／K 棟前方',N'K'),
(N'P03',N'L／N 棟附近',N'L'),(N'P04',N'S／T 階梯廣場下方',N'S'),
(N'P05',N'S／T 階梯廣場上方',N'T'),(N'P06',N'A／B／C 棟前方',N'A'),
(N'P07',N'D／E 棟附近',N'D'),(N'P08',N'U 棟前方',N'U'),
(N'P09',N'U 棟後方新宿舍',NULL),(N'P10',N'H／G／P 棟道路',N'G');
INSERT INTO dbo.PanoramaScenes(SceneCode,SceneName,BuildingCode)
SELECT s.Code,s.Name,s.Building FROM @Seed s
WHERE NOT EXISTS(SELECT 1 FROM dbo.PanoramaScenes p WHERE p.SceneCode=s.Code);
