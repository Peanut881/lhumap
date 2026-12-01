-- 龍華科技大學 3D 智慧校園資料庫第一版 (SQL Server)
IF DB_ID(N'LHU3DCampusDB') IS NULL CREATE DATABASE LHU3DCampusDB;
GO
USE LHU3DCampusDB;
GO
CREATE TABLE DataSources(SourceID INT IDENTITY PRIMARY KEY, Title NVARCHAR(200) NOT NULL, SourceURL NVARCHAR(1000), VerifiedAt DATETIME2 NULL, LicenseNote NVARCHAR(500));
CREATE TABLE Buildings(BuildingID INT IDENTITY PRIMARY KEY, Code NVARCHAR(10) NOT NULL UNIQUE, Name NVARCHAR(150) NOT NULL, IsDormitory BIT NOT NULL DEFAULT 0, InteriorEnabled BIT NOT NULL DEFAULT 1, X FLOAT NULL, Y FLOAT NULL, Z FLOAT NULL, SourceID INT NULL REFERENCES DataSources(SourceID));
CREATE TABLE Floors(FloorID INT IDENTITY PRIMARY KEY, BuildingID INT NOT NULL REFERENCES Buildings(BuildingID), FloorNumber INT NOT NULL, FloorLabel NVARCHAR(20) NOT NULL, IsVerified BIT NOT NULL DEFAULT 0, CONSTRAINT UQ_Floor UNIQUE(BuildingID,FloorNumber));
CREATE TABLE Spaces(SpaceID INT IDENTITY PRIMARY KEY, FloorID INT NOT NULL REFERENCES Floors(FloorID), RoomCode NVARCHAR(30), Name NVARCHAR(150) NOT NULL, SpaceType NVARCHAR(40) NOT NULL, X FLOAT NULL,Y FLOAT NULL,Z FLOAT NULL, IsPublic BIT NOT NULL DEFAULT 1, VerificationStatus NVARCHAR(30) NOT NULL DEFAULT N'待確認',SourceID INT NULL REFERENCES DataSources(SourceID));
CREATE TABLE Facilities(FacilityID INT IDENTITY PRIMARY KEY, FloorID INT NOT NULL REFERENCES Floors(FloorID), FacilityType NVARCHAR(50) NOT NULL, Name NVARCHAR(100), X FLOAT NULL,Y FLOAT NULL,Z FLOAT NULL, IsPublic BIT NOT NULL DEFAULT 1);
CREATE TABLE Entrances(EntranceID INT IDENTITY PRIMARY KEY, BuildingID INT NOT NULL REFERENCES Buildings(BuildingID), FloorID INT NULL REFERENCES Floors(FloorID), Name NVARCHAR(100), NodeID INT NULL);
CREATE TABLE MapNodes(NodeID INT IDENTITY PRIMARY KEY, FloorID INT NULL REFERENCES Floors(FloorID), NodeType NVARCHAR(30) NOT NULL, X FLOAT NOT NULL,Y FLOAT NOT NULL,Z FLOAT NOT NULL, IsAccessible BIT NOT NULL DEFAULT 1);
CREATE TABLE MapEdges(EdgeID INT IDENTITY PRIMARY KEY, FromNodeID INT NOT NULL REFERENCES MapNodes(NodeID), ToNodeID INT NOT NULL REFERENCES MapNodes(NodeID), DistanceMeters FLOAT NOT NULL CHECK(DistanceMeters>=0), IsAccessible BIT NOT NULL DEFAULT 1, IsBidirectional BIT NOT NULL DEFAULT 1);
ALTER TABLE Entrances ADD CONSTRAINT FK_Entrance_Node FOREIGN KEY(NodeID) REFERENCES MapNodes(NodeID);
CREATE TABLE Models(ModelID INT IDENTITY PRIMARY KEY, BuildingID INT NOT NULL REFERENCES Buildings(BuildingID), FloorID INT NULL REFERENCES Floors(FloorID), ModelPath NVARCHAR(500) NOT NULL, ModelType NVARCHAR(30) NOT NULL, IsVerified BIT NOT NULL DEFAULT 0);
CREATE TABLE Roles(RoleID INT IDENTITY PRIMARY KEY, RoleName NVARCHAR(50) NOT NULL UNIQUE);
CREATE TABLE Users(UserID INT IDENTITY PRIMARY KEY, Username NVARCHAR(100) NOT NULL UNIQUE, PasswordHash NVARCHAR(500) NOT NULL, RoleID INT NOT NULL REFERENCES Roles(RoleID));
CREATE TABLE SurveyRecords(SurveyID INT IDENTITY PRIMARY KEY, BuildingID INT NOT NULL REFERENCES Buildings(BuildingID), FloorID INT NULL REFERENCES Floors(FloorID), Notes NVARCHAR(1000), SourceID INT NULL REFERENCES DataSources(SourceID), SurveyedAt DATETIME2 NOT NULL DEFAULT SYSDATETIME(), VerificationStatus NVARCHAR(30) NOT NULL DEFAULT N'待確認');
INSERT INTO DataSources(Title,SourceURL) VALUES(N'龍華科技大學官方校園平面圖',N'https://www.lhu.edu.tw/p/405-1000-8629%2Cc955.php?Lang=zh-tw');
INSERT INTO Buildings(Code,Name,IsDormitory,InteriorEnabled,SourceID) VALUES
('A',N'機械工程系二館',0,1,1),('B',N'機械工程系一館',0,1,1),('C',N'電子工程系',0,1,1),('D',N'創新育成中心',0,1,1),('E',N'電漿研究中心',0,1,1),('F',N'工程學院與資訊相關系所',0,1,1),('G',N'人文暨設計學院',0,1,1),('H',N'半導體工程系',0,1,1),('K',N'管理學院',0,1,1),('L',N'資訊圖書處',0,1,1),('M',N'學生宿舍',1,0,1),('N',N'法民紀念館與行政單位',0,1,1),('P',N'多媒體與遊戲發展相關系所',0,1,1),('S',N'教學大樓',0,1,1),('T',N'教學大樓',0,1,1),('U',N'學生活動中心',0,1,1),('W',N'學生宿舍',1,0,1);
INSERT INTO DataSources(Title,SourceURL) VALUES(N'通識教育中心官方位置',N'https://lcs.lhu.edu.tw/p/412-1024-907.php');
INSERT INTO Floors(BuildingID,FloorNumber,FloorLabel,IsVerified) SELECT BuildingID,3,N'3F',1 FROM Buildings WHERE Code='U';
INSERT INTO Spaces(FloorID,RoomCode,Name,SpaceType,VerificationStatus,SourceID) SELECT FloorID,N'U315',N'通識教育中心',N'辦公室',N'官方確認',2 FROM Floors WHERE BuildingID=(SELECT BuildingID FROM Buildings WHERE Code='U') AND FloorNumber=3;
SELECT Code,Name,IsDormitory,InteriorEnabled FROM Buildings ORDER BY Code;
